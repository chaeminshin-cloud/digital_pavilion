# encoding: UTF-8
# 유닛 .dae(8개 또는 한 파일로 모은 units_all.dae)를 한 번에 .skp로 바꾸는 스크립트
#
# 쓰는 법: SketchUp에서 새 파일을 열고, 창 › Ruby 콘솔에 아래 한 줄을 붙여넣기
#   load "경로/unit_to_skp.rb"
# unit_05.dae ~ unit_12.dae가 있는 폴더를 고르면 같은 폴더에 unit_05.skp ~ unit_12.skp가 생겨요.
# 지금 열린 모델은 비우고 쓰니, 작업 중인 파일이 아니라 꼭 새 파일에서 실행하세요.

require 'sketchup.rb'

module PavilionUnits
  # 구성요소 이름 → [태그, 색]
  TAGS = {
    '외장 패널 5'    => ['U1_외장 패널',    [0xe4, 0xe7, 0xea]],
    '단열·프레임 80' => ['U2_단열·프레임',  [0xea, 0xd9, 0xa6]],
    '내장 합판 15'   => ['U3_내장 합판',    [0xcf, 0xa8, 0x78]],
    '문'             => ['U4_문·창',        [0x2a, 0x35, 0x50]],
    '창'             => ['U4_문·창',        [0x2a, 0x35, 0x50]],
    '가구'           => ['U5_가구',         [0xc9, 0xb5, 0x91]],
    '부착부'         => ['U6_부착부',       [0x13, 0x8a, 0x99]],
    '계단·사다리'    => ['U7_발판·바닥',    [0xb9, 0xb2, 0xa6]],
    '바닥판'         => ['U7_발판·바닥',    [0xb9, 0xb2, 0xa6]],
    '앞 칸 바닥_참고' => ['U7_발판·바닥',   [0xb9, 0xb2, 0xa6]],
    '틀_참고'        => ['U8_틀 (참고)',    [0x33, 0x38, 0x3d]]
  }.freeze

  def self.clear(model)
    model.entities.clear!
    model.definitions.purge_unused
    model.materials.purge_unused
    model.layers.purge_unused
  end

  def self.tag(model, entities)
    entities.each do |e|
      next unless e.is_a?(Sketchup::ComponentInstance) || e.is_a?(Sketchup::Group)
      defn = e.definition
      name = [e.name, defn.name].map { |n| n.to_s.sub(/#\d+\z/, '') }.find { |n| TAGS.key?(n) }
      if name
        tag_name, rgb = TAGS[name]
        layer = model.layers[tag_name] || model.layers.add(tag_name)
        layer.color = Sketchup::Color.new(*rgb) if layer.respond_to?(:color=)
        e.layer = layer
      else
        tag(model, defn.entities)
      end
    end
  end

  def self.run
    model = Sketchup.active_model
    if model.entities.length > 0
      ok = UI.messagebox("지금 열린 모델의 내용을 지우고 변환합니다. 계속할까요?\n(작업 중인 파일이면 취소하고 새 파일에서 실행하세요)", MB_OKCANCEL)
      return unless ok == IDOK
    end
    dir = UI.select_directory(title: 'unit_05.dae ~ unit_12.dae가 있는 폴더')
    return unless dir
    files = Dir.children(dir).select { |f| f =~ /\A(unit_\d\d|units_all)\.dae\z/ }.sort
    return UI.messagebox('이 폴더에 unit_05.dae나 units_all.dae 같은 파일이 없어요.') if files.empty?

    done = []
    files.each do |f|
      clear(model)
      next puts("[유닛] 가져오기 실패: #{f}") unless model.import(File.join(dir, f), false)
      tag(model, model.entities)
      model.active_view.zoom_extents
      out = File.join(dir, f.sub(/\.dae\z/, '.skp'))
      model.save_copy(out) ? done << File.basename(out) : puts("[유닛] 저장 실패: #{out}")
    end
    UI.messagebox("#{done.size}개를 저장했어요.\n#{done.join("\n")}")
  end
end

PavilionUnits.run
