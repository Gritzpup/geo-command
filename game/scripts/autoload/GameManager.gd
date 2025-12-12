extends Node
## Global game manager singleton

signal game_state_changed(new_state: String)
signal nation_selected(nation_id: String)
signal conflict_selected(conflict_id: String)

enum GameState {
	MENU,
	WORLD_MAP,
	BATTLE,
	BRIEFING
}

var current_state: GameState = GameState.MENU
var selected_nation_id: String = ""
var selected_conflict_id: String = ""
var player_name: String = "Commander"

func _ready() -> void:
	print("[GameManager] Initialized")

func change_state(new_state: GameState) -> void:
	current_state = new_state
	game_state_changed.emit(_state_to_string(new_state))
	print("[GameManager] State changed to: ", _state_to_string(new_state))

func _state_to_string(state: GameState) -> String:
	match state:
		GameState.MENU: return "MENU"
		GameState.WORLD_MAP: return "WORLD_MAP"
		GameState.BATTLE: return "BATTLE"
		GameState.BRIEFING: return "BRIEFING"
		_: return "UNKNOWN"

func select_nation(nation_id: String) -> void:
	selected_nation_id = nation_id
	nation_selected.emit(nation_id)
	print("[GameManager] Nation selected: ", nation_id)

func select_conflict(conflict_id: String) -> void:
	selected_conflict_id = conflict_id
	conflict_selected.emit(conflict_id)
	print("[GameManager] Conflict selected: ", conflict_id)

func go_to_world_map() -> void:
	change_state(GameState.WORLD_MAP)
	get_tree().change_scene_to_file("res://scenes/world_map/WorldMap.tscn")

func go_to_main_menu() -> void:
	change_state(GameState.MENU)
	get_tree().change_scene_to_file("res://scenes/main_menu/MainMenu.tscn")

func go_to_battle(battle_id: String) -> void:
	change_state(GameState.BATTLE)
	# TODO: Load battle scene with specific battle data
	get_tree().change_scene_to_file("res://scenes/battle/Battle.tscn")

func go_to_briefing(mission_id: String) -> void:
	change_state(GameState.BRIEFING)
	# TODO: Load briefing with mission data
	get_tree().change_scene_to_file("res://scenes/briefing/Briefing.tscn")
