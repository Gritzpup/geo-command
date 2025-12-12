extends Control
## Mission briefing screen

@onready var mission_title: Label = $VBoxContainer/MissionTitle
@onready var briefing_text: RichTextLabel = $VBoxContainer/BriefingText
@onready var objectives_list: VBoxContainer = $VBoxContainer/ObjectivesList

var current_mission: Dictionary = {}

func _ready() -> void:
	print("[Briefing] Scene loaded")
	# TODO: Load mission data from server

func load_mission(mission: Dictionary) -> void:
	current_mission = mission

	mission_title.text = mission.get("title", "MISSION BRIEFING")
	briefing_text.text = mission.get("briefing", "No briefing available.")

	# Clear and populate objectives
	for child in objectives_list.get_children():
		child.queue_free()

	var objectives = mission.get("objectives", [])
	for obj in objectives:
		var obj_label = Label.new()
		var prefix = "[OPTIONAL] " if obj.get("isOptional", false) else "* "
		obj_label.text = prefix + obj.get("description", "Unknown objective")
		objectives_list.add_child(obj_label)

func _on_accept_pressed() -> void:
	# TODO: Join the battle
	var battle_id = current_mission.get("battleId", "")
	if battle_id:
		GameManager.go_to_battle(battle_id)
	else:
		print("[Briefing] No battle ID available")

func _on_decline_pressed() -> void:
	GameManager.go_to_world_map()
