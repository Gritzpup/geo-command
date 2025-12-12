extends Node
## Global world state manager - mirrors server state

signal state_updated
signal nation_updated(nation_id: String)
signal tension_updated(nation_a: String, nation_b: String, level: float)
signal conflict_added(conflict: Dictionary)
signal event_added(event: Dictionary)

# World data
var tick: int = 0
var game_time: String = ""
var global_stability: float = 50.0
var nations: Dictionary = {}  # nation_id -> NationData
var tensions: Array = []  # Array of TensionPair
var conflicts: Array = []  # Array of Conflict
var recent_events: Array = []  # Array of WorldEvent

# Nation data structure
class NationData:
	var id: String
	var name: String
	var code: String
	var capital: String
	var government: String
	var resources: Dictionary
	var military: Dictionary
	var stability: float
	var economy: float
	var population: float
	var allies: Array
	var enemies: Array
	var color: String

	func _init(data: Dictionary) -> void:
		id = data.get("id", "")
		name = data.get("name", "")
		code = data.get("code", "")
		capital = data.get("capital", "")
		government = data.get("government", "")
		resources = data.get("resources", {})
		military = data.get("military", {})
		stability = data.get("stability", 50.0)
		economy = data.get("economy", 50.0)
		population = data.get("population", 0.0)
		allies = data.get("allies", [])
		enemies = data.get("enemies", [])
		color = data.get("color", "#808080")

func _ready() -> void:
	print("[WorldState] Initialized")

## Update state from server data
func update_from_server(state: Dictionary) -> void:
	tick = state.get("tick", tick)
	game_time = state.get("gameTime", game_time)
	global_stability = state.get("globalStability", global_stability)

	# Update nations
	var nations_data = state.get("nations", {})
	for nation_id in nations_data:
		var nation_dict = nations_data[nation_id]
		nations[nation_id] = NationData.new(nation_dict)
		nation_updated.emit(nation_id)

	# Update tensions
	tensions = state.get("tensions", tensions)
	for tension in tensions:
		tension_updated.emit(
			tension.get("nationA", ""),
			tension.get("nationB", ""),
			tension.get("level", 0)
		)

	# Update conflicts
	conflicts = state.get("activeConflicts", conflicts)

	state_updated.emit()
	print("[WorldState] Updated - Tick: ", tick, ", Nations: ", nations.size())

## Add a new event
func add_event(event: Dictionary) -> void:
	recent_events.push_front(event)
	if recent_events.size() > 100:
		recent_events.pop_back()
	event_added.emit(event)

## Add a new conflict
func add_conflict(conflict: Dictionary) -> void:
	# Check if conflict already exists
	for existing in conflicts:
		if existing.get("id") == conflict.get("id"):
			return

	conflicts.append(conflict)
	conflict_added.emit(conflict)

## Get nation by ID
func get_nation(nation_id: String) -> NationData:
	return nations.get(nation_id)

## Get tension between two nations
func get_tension(nation_a: String, nation_b: String) -> float:
	for tension in tensions:
		var a = tension.get("nationA", "")
		var b = tension.get("nationB", "")
		if (a == nation_a and b == nation_b) or (a == nation_b and b == nation_a):
			return tension.get("level", 0)
	return 0.0

## Get all nations in a conflict
func get_nations_in_conflict() -> Array:
	var result = []
	for conflict in conflicts:
		var sides = conflict.get("belligerents", {})
		for nation_id in sides.get("sideA", []):
			if nation_id not in result:
				result.append(nation_id)
		for nation_id in sides.get("sideB", []):
			if nation_id not in result:
				result.append(nation_id)
	return result

## Check if a nation is at war
func is_nation_at_war(nation_id: String) -> bool:
	for conflict in conflicts:
		var sides = conflict.get("belligerents", {})
		if nation_id in sides.get("sideA", []) or nation_id in sides.get("sideB", []):
			return true
	return false

## Get conflicts for a nation
func get_nation_conflicts(nation_id: String) -> Array:
	var result = []
	for conflict in conflicts:
		var sides = conflict.get("belligerents", {})
		if nation_id in sides.get("sideA", []) or nation_id in sides.get("sideB", []):
			result.append(conflict)
	return result
