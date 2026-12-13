# encoding: UTF-8
# 파빌리온 패널 — 조합기에서 내보낸 pavilion.dae를 SketchUp에서 렌더 장면으로 정리하는 스크립트
#
# 설치: 이 파일을 SketchUp Plugins 폴더에 복사하고 SketchUp을 다시 켜기
#   Windows: %AppData%\SketchUp\SketchUp 20XX\SketchUp\Plugins
#   macOS:   ~/Library/Application Support/SketchUp 20XX/SketchUp/Plugins
#   (또는 창 › Ruby 콘솔에서  load "경로/pavilion_panel.rb")
#
# 메뉴: 확장 프로그램(Extensions) › 파빌리온 패널
#   1. 모듈 종류별 태그 정리   — 그룹 이름(05_캡슐 단층_2층_#3 …)을 읽어 5개 태그에 나눠 담음
#   2. 렌더 장면 만들기        — 클레이 톤 스타일 + 장면 3개(R1 아이소 / R2 눈높이 / R3 조감)
#   3. 렌더 이미지 내보내기    — 장면마다 PNG를 고정된 이름으로 저장(같은 이름 덮어쓰기)
#   4. 한 번에 모두             — 1→2→3 순서대로
#
# 팔레트는 조합기(index.html)의 PANEL_FAM과 같은 순서·같은 이름을 씁니다.

require 'sketchup.rb'

module PavilionPanel
  # [태그 이름, 다이어그램 색, 렌더(클레이) 색]
  FAMILIES = {
    frame:   ['P1_뼈대',     [0x33, 0x38, 0x3d], [0x6a, 0x6e, 0x72]],
    floor:   ['P2_바닥·계단', [0xd6, 0xa0, 0x4f], [0xe6, 0xe1, 0xd8]],
    capsule: ['P3_캡슐',     [0x8e, 0xa5, 0xc9], [0xf3, 0xf1, 0xec]],
    facade:  ['P4_파사드',   [0xa6, 0x9c, 0xbd], [0xd9, 0xd6, 0xcf]],
    green:   ['P5_그린',     [0x6f, 0x9f, 0x68], [0x7f, 0xa3, 0x76]]
  }.freeze

  # 원소 번호 → 족 (조합기 EL 표와 같음)
  def self.family_of_number(n)
    case n
    when 1..4   then :frame
    when 5..12  then :capsule
    when 13..28 then :floor     # 채우기·비우기·사선
    when 29..34 then :facade
    when 35..38 then :green
    end
  end

  def self.family_of_name(name)
    nm = name.to_s.sub(/#\d+\z/, '')
    return :frame if nm.start_with?('R1_')
    return family_of_number(Regexp.last_match(1).to_i) if nm =~ /\A(\d{2})_/
    nil
  end

  RENDER_W = 3600
  RENDER_H = 2400

  # ---------- 1. 태그 ----------
  def self.ensure_tags(model, mode)
    FAMILIES.map do |key, (name, dia, clay)|
      layer = model.layers[name] || model.layers.add(name)
      rgb = mode == :render ? clay : dia
      layer.color = Sketchup::Color.new(*rgb) if layer.respond_to?(:color=)
      [key, layer]
    end.to_h
  end

  def self.tag_modules
    model = Sketchup.active_model
    model.start_operation('파빌리온 태그 정리', true)
    tags = ensure_tags(model, :diagram)
    count = Hash.new(0)
    seen = {}
    walk = lambda do |entities|
      entities.each do |e|
        next unless e.is_a?(Sketchup::ComponentInstance) || e.is_a?(Sketchup::Group)
        defn = e.respond_to?(:definition) ? e.definition : e.entities.parent
        fam = family_of_name(e.name) || family_of_name(defn.name)
        if fam
          e.layer = tags[fam]
          count[fam] += 1
        end
        next if seen[defn]
        seen[defn] = true
        walk.call(defn.entities)
      end
    end
    walk.call(model.entities)
    model.commit_operation
    msg = FAMILIES.map { |k, v| "#{v[0]} #{count[k]}" }.join(' · ')
    if count.values.sum.zero?
      UI.messagebox("모듈 이름을 찾지 못했어요. 조합기에서 내보낸 pavilion.dae를 가져온(import) 모델인지 확인해 주세요.")
    else
      puts "[파빌리온] 태그 정리: #{msg}"
    end
    count
  end

  # ---------- 2. 렌더 스타일 + 장면 ----------
  def self.set_opt(hash, key, value)
    hash[key] = value
  rescue StandardError
    nil
  end

  def self.apply_render_style(model)
    ensure_tags(model, :render)
    ro = model.rendering_options
    {
      'RenderMode' => 2,               # 음영
      'DisplayColorByLayer' => true,   # 태그 색으로 칠하기 (클레이 + 그린만 색)
      'EdgeColorMode' => 0,
      'ForegroundColor' => Sketchup::Color.new(70, 74, 78),
      'EdgeDisplayMode' => 1,
      'DrawSilhouettes' => true,
      'SilhouetteWidth' => 2,
      'DrawDepthQue' => false,
      'ExtendLines' => false,
      'DrawLineEnds' => false,
      'JitterEdges' => false,
      'DrawGround' => false,
      'DrawHorizon' => false,
      'BackgroundColor' => Sketchup::Color.new(250, 250, 248),
      'DisplaySketchAxes' => false,
      'DisplayInstanceAxes' => false,
      'DisplayFog' => false,
      'Texture' => false
    }.each { |k, v| set_opt(ro, k, v) }

    si = model.shadow_info
    set_opt(si, 'DisplayShadows', true)
    set_opt(si, 'UseSunForAllShading', true)
    set_opt(si, 'Light', 82)
    set_opt(si, 'Dark', 52)
    set_opt(si, 'DisplayOnGroundPlane', true)
    set_opt(si, 'ShadowTime', Time.utc(2026, 10, 15, 5, 30, 0)) # 서울 오후 2시 30분 무렵, 그림자가 길게 들어오는 각도
    model.active_view.invalidate
  end

  def self.model_bounds(model)
    bb = Geom::BoundingBox.new
    model.entities.each { |e| bb.add(e.bounds) if e.respond_to?(:bounds) && e.visible? }
    bb
  end

  def self.add_scene(model, name, camera)
    view = model.active_view
    view.camera = camera
    yield view if block_given?
    page = model.pages[name]
    if page
      page.update
    else
      page = model.pages.add(name)
    end
    page
  end

  def self.make_scenes
    model = Sketchup.active_model
    tag_modules if FAMILIES.values.none? { |v| model.layers[v[0]] }
    model.start_operation('파빌리온 렌더 장면', true)
    apply_render_style(model)
    bb = model_bounds(model)
    c = bb.center
    r = [bb.width, bb.height, bb.depth].max
    m = 1.m # 1미터 (SketchUp 내부 단위는 인치)

    # R1: 평행 투영 아이소 — 조합기 다이어그램과 같은 방향
    dir = Geom::Vector3d.new(1.0, -1.25, 0.95).normalize # SketchUp은 Z가 위
    eye = c.offset(dir, r * 4)
    cam = Sketchup::Camera.new(eye, c, Z_AXIS)
    cam.perspective = false
    add_scene(model, 'R1_아이소 렌더', cam) { |v| v.zoom_extents; v.zoom(0.92) }

    # R2: 눈높이 1.6m, 수평 시선 → 세로선이 똑바로 서는 2점 투시
    eye_h = 1.6 * m
    back = [r * 1.15, 14 * m].max
    eye2 = Geom::Point3d.new(c.x + back * 0.62, c.y - back * 0.78, bb.min.z + eye_h)
    tgt2 = Geom::Point3d.new(c.x, c.y, bb.min.z + eye_h)
    cam2 = Sketchup::Camera.new(eye2, tgt2, Z_AXIS, true, 50)
    add_scene(model, 'R2_눈높이', cam2)

    # R3: 조감 투시 — 반대편 모서리에서
    eye3 = c.offset(Geom::Vector3d.new(-0.9, -1.1, 1.05).normalize, r * 2.3)
    cam3 = Sketchup::Camera.new(eye3, c, Z_AXIS, true, 35)
    add_scene(model, 'R3_조감', cam3) { |v| v.zoom_extents; v.zoom(0.9) }

    model.pages.selected_page = model.pages['R1_아이소 렌더']
    model.commit_operation
    puts '[파빌리온] 장면 3개 만들기 완료 (카메라는 장면에서 손으로 다듬은 뒤 장면 업데이트 하면 돼요)'
  end

  # ---------- 3. 이미지 내보내기 ----------
  FILES = { 'R1_아이소 렌더' => 'render_iso.png', 'R2_눈높이' => 'render_eye.png', 'R3_조감' => 'render_bird.png' }.freeze

  def self.out_dir(model)
    saved = model.get_attribute('pavilion_panel', 'out_dir')
    return saved if saved && File.directory?(saved)
    start = model.path.empty? ? Dir.home : File.dirname(model.path)
    dir = UI.select_directory(title: '렌더 이미지를 저장할 폴더 (조합기 패널 폴더와 같게)', directory: start)
    model.set_attribute('pavilion_panel', 'out_dir', dir) if dir
    dir
  end

  def self.export_renders(ask_folder = false)
    model = Sketchup.active_model
    model.set_attribute('pavilion_panel', 'out_dir', nil) if ask_folder
    dir = out_dir(model)
    return unless dir
    view = model.active_view
    done = []
    FILES.each do |scene, file|
      page = model.pages[scene]
      next unless page
      model.pages.selected_page = page
      view.camera = page.camera # 장면 전환 애니메이션 없이 바로
      ok = view.write_image(filename: File.join(dir, file), width: RENDER_W, height: RENDER_H,
                            antialias: true, transparent: false, compression: 0.9)
      done << file if ok
    end
    if done.empty?
      UI.messagebox('내보낼 장면이 없어요. 먼저 "렌더 장면 만들기"를 실행해 주세요.')
    else
      puts "[파빌리온] #{dir} 에 저장: #{done.join(', ')}"
      UI.messagebox("#{done.length}장 저장했어요.\n#{dir}\n\nLayOut에서 참조 업데이트만 하면 바뀐 이미지로 갈아끼워져요.")
    end
  end

  def self.diagram_colors
    model = Sketchup.active_model
    model.start_operation('파빌리온 다이어그램 색', true)
    ensure_tags(model, :diagram)
    set_opt(model.rendering_options, 'DisplayColorByLayer', true)
    model.commit_operation
  end

  def self.run_all
    tag_modules
    make_scenes
    export_renders
  end

  unless file_loaded?(__FILE__)
    menu = UI.menu('Extensions').add_submenu('파빌리온 패널')
    menu.add_item('1. 모듈 종류별 태그 정리') { tag_modules }
    menu.add_item('2. 렌더 장면 만들기') { make_scenes }
    menu.add_item('3. 렌더 이미지 내보내기') { export_renders }
    menu.add_separator
    menu.add_item('한 번에 모두 (1 → 2 → 3)') { run_all }
    menu.add_separator
    menu.add_item('태그를 다이어그램 색으로') { diagram_colors }
    menu.add_item('저장 폴더 다시 고르기') { export_renders(true) }
    file_loaded(__FILE__)
  end
end
