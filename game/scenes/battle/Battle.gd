extends Control
## Main battle controller - handles RTS gameplay

signal battle_ended(result: Dictionary)

enum BattleState { PREPARING, ACTIVE, PAUSED, VICTORY, DEFEAT }
enum CommandMode { NONE, MOVE, ATTACK }

@onready var battle_map: Node2D = $MapContainer/SubViewport/BattleMap
@onready var camera: Camera2D = $MapContainer/SubViewport/BattleMap/Camera2D
@onready var units_container: Node2D = $MapContainer/SubViewport/BattleMap/Units
@onready var selection_box: ColorRect = $UI/SelectionBox
@onready var selection_panel: PanelContainer = $UI/SelectionPanel
@onready var mission_name_label: Label = $UI/TopBar/HBoxContainer/MissionName
@onready var objective_label: Label = $UI/TopBar/HBoxContainer/ObjectiveLabel
@onready var timer_label: Label = $UI/TopBar/HBoxContainer/TimerLabel
@onready var friendly_count_label: Label = $UI/ResourcePanel/VBoxContainer/FriendlyCount
@onready var enemy_count_label: Label = $UI/ResourcePanel/VBoxContainer/EnemyCount
@onready var supply_label: Label = $UI/ResourcePanel/VBoxContainer/SupplyLabel

# Selection panel elements
@onready var unit_name_label: Label = $UI/SelectionPanel/VBoxContainer/UnitName
@onready var unit_type_label: Label = $UI/SelectionPanel/VBoxContainer/UnitType
@onready var health_bar: ProgressBar = $UI/SelectionPanel/VBoxContainer/HealthBar
@onready var health_label: Label = $UI/SelectionPanel/VBoxContainer/HealthLabel
@onready var morale_bar: ProgressBar = $UI/SelectionPanel/VBoxContainer/MoraleBar
@onready var morale_label: Label = $UI/SelectionPanel/VBoxContainer/MoraleLabel

# Battle state
var state: BattleState = BattleState.PREPARING
var command_mode: CommandMode = CommandMode.NONE
var battle_time: float = 0.0
var is_no_win: bool = false
var supply_level: float = 100.0

# Selection
var selected_units: Array = []
var selection_start: Vector2 = Vector2.ZERO
var is_selecting: bool = false

# Camera
var camera_speed: float = 500.0
var camera_zoom_speed: float = 0.1
var min_zoom: float = 0.5
var max_zoom: float = 2.0

# Mission data
var mission_data: Dictionary = {}
var objective_time_limit: float = 0.0

const UnitScene = preload("res://scripts/units/Unit.tscn")

var ai_commander: AICommander

func _ready() -> void:
	state = BattleState.PREPARING
	_setup_test_battle()
	_setup_ai_commander()
	state = BattleState.ACTIVE
	print("[Battle] Battle started")

func _setup_ai_commander() -> void:
	ai_commander = AICommander.new()
	ai_commander.behavior = AICommander.AIBehavior.BALANCED
	ai_commander.aggression = 0.7
	add_child(ai_commander)
	ai_commander.initialize(units_container, "enemy")

func _process(delta: float) -> void:
	if state == BattleState.ACTIVE:
		battle_time += delta
		_update_timer()
		_check_victory_conditions()

	_handle_camera_input(delta)
	_update_force_counts()

func _input(event: InputEvent) -> void:
	if state != BattleState.ACTIVE:
		return

	# Mouse button events
	if event is InputEventMouseButton:
		_handle_mouse_button(event)

	# Mouse motion for selection box
	if event is InputEventMouseMotion and is_selecting:
		_update_selection_box(event.position)

func _handle_mouse_button(event: InputEventMouseButton) -> void:
	var viewport = $MapContainer/SubViewport
	var world_pos = _screen_to_world(event.position)

	if event.button_index == MOUSE_BUTTON_LEFT:
		if event.pressed:
			# Start selection
			is_selecting = true
			selection_start = event.position
			selection_box.position = event.position
			selection_box.size = Vector2.ZERO
			selection_box.visible = true

			# Check for command mode clicks
			if command_mode == CommandMode.MOVE:
				_execute_move_command(world_pos)
				command_mode = CommandMode.NONE
			elif command_mode == CommandMode.ATTACK:
				_execute_attack_command(world_pos)
				command_mode = CommandMode.NONE
		else:
			# End selection
			is_selecting = false
			selection_box.visible = false
			_perform_selection(selection_start, event.position)

	elif event.button_index == MOUSE_BUTTON_RIGHT and event.pressed:
		# Right click - context action
		if selected_units.size() > 0:
			var target_unit = _get_unit_at_position(world_pos)
			if target_unit and target_unit.faction != "player":
				_execute_attack_command(world_pos)
			else:
				_execute_move_command(world_pos)

	# Zoom
	elif event.button_index == MOUSE_BUTTON_WHEEL_UP:
		camera.zoom = (camera.zoom + Vector2(camera_zoom_speed, camera_zoom_speed)).clamp(
			Vector2(min_zoom, min_zoom), Vector2(max_zoom, max_zoom))
	elif event.button_index == MOUSE_BUTTON_WHEEL_DOWN:
		camera.zoom = (camera.zoom - Vector2(camera_zoom_speed, camera_zoom_speed)).clamp(
			Vector2(min_zoom, min_zoom), Vector2(max_zoom, max_zoom))

func _handle_camera_input(delta: float) -> void:
	var move_dir = Vector2.ZERO

	if Input.is_action_pressed("camera_pan_up"):
		move_dir.y -= 1
	if Input.is_action_pressed("camera_pan_down"):
		move_dir.y += 1
	if Input.is_action_pressed("camera_pan_left"):
		move_dir.x -= 1
	if Input.is_action_pressed("camera_pan_right"):
		move_dir.x += 1

	camera.position += move_dir.normalized() * camera_speed * delta / camera.zoom.x

func _screen_to_world(screen_pos: Vector2) -> Vector2:
	# Convert screen position to world position
	var viewport_size = $MapContainer/SubViewport.size
	var camera_pos = camera.position
	var zoom = camera.zoom

	var world_pos = (screen_pos - Vector2(viewport_size) / 2) / zoom + camera_pos
	return world_pos

func _update_selection_box(current_pos: Vector2) -> void:
	var top_left = Vector2(
		min(selection_start.x, current_pos.x),
		min(selection_start.y, current_pos.y)
	)
	var size = Vector2(
		abs(current_pos.x - selection_start.x),
		abs(current_pos.y - selection_start.y)
	)
	selection_box.position = top_left
	selection_box.size = size

func _perform_selection(start: Vector2, end: Vector2) -> void:
	# Clear previous selection
	for unit in selected_units:
		if is_instance_valid(unit):
			unit.set_selected(false)
	selected_units.clear()

	# Get selection rect in world coords
	var world_start = _screen_to_world(start)
	var world_end = _screen_to_world(end)
	var selection_rect = Rect2(
		Vector2(min(world_start.x, world_end.x), min(world_start.y, world_end.y)),
		Vector2(abs(world_end.x - world_start.x), abs(world_end.y - world_start.y))
	)

	# If tiny rect, do point selection
	if selection_rect.size.length() < 10:
		var unit = _get_unit_at_position(world_start)
		if unit and unit.faction == "player":
			selected_units.append(unit)
			unit.set_selected(true)
	else:
		# Box selection
		for unit in units_container.get_children():
			if unit.faction == "player" and selection_rect.has_point(unit.position):
				selected_units.append(unit)
				unit.set_selected(true)

	_update_selection_panel()

func _get_unit_at_position(pos: Vector2) -> Node2D:
	var closest_unit = null
	var closest_dist = 50.0  # Selection radius

	for unit in units_container.get_children():
		var dist = unit.position.distance_to(pos)
		if dist < closest_dist:
			closest_dist = dist
			closest_unit = unit

	return closest_unit

func _update_selection_panel() -> void:
	if selected_units.size() == 0:
		selection_panel.visible = false
		return

	selection_panel.visible = true

	if selected_units.size() == 1:
		var unit = selected_units[0]
		unit_name_label.text = unit.unit_name
		unit_type_label.text = "Type: " + unit.unit_type
		health_bar.value = unit.health
		health_label.text = "Health: %d/100" % unit.health
		morale_bar.value = unit.morale
		morale_label.text = "Morale: %d/100" % unit.morale
	else:
		unit_name_label.text = "%d Units Selected" % selected_units.size()
		unit_type_label.text = "Multiple types"
		var avg_health = 0.0
		var avg_morale = 0.0
		for unit in selected_units:
			avg_health += unit.health
			avg_morale += unit.morale
		avg_health /= selected_units.size()
		avg_morale /= selected_units.size()
		health_bar.value = avg_health
		health_label.text = "Avg Health: %d" % avg_health
		morale_bar.value = avg_morale
		morale_label.text = "Avg Morale: %d" % avg_morale

func _execute_move_command(target: Vector2) -> void:
	for unit in selected_units:
		if is_instance_valid(unit):
			unit.move_to(target)

func _execute_attack_command(target: Vector2) -> void:
	var target_unit = _get_unit_at_position(target)
	for unit in selected_units:
		if is_instance_valid(unit):
			if target_unit:
				unit.attack_target(target_unit)
			else:
				unit.attack_move_to(target)

func _update_timer() -> void:
	var minutes = int(battle_time) / 60
	var seconds = int(battle_time) % 60
	timer_label.text = "%02d:%02d" % [minutes, seconds]

	# Color timer red for no-win scenarios
	if is_no_win:
		timer_label.modulate = Color.RED

func _update_force_counts() -> void:
	var friendly = 0
	var enemy = 0

	for unit in units_container.get_children():
		if unit.faction == "player":
			friendly += 1
		else:
			enemy += 1

	friendly_count_label.text = "Friendly: %d" % friendly
	enemy_count_label.text = "Enemy: %d" % enemy

func _check_victory_conditions() -> void:
	var friendly_count = 0
	var enemy_count = 0

	for unit in units_container.get_children():
		if unit.health > 0:
			if unit.faction == "player":
				friendly_count += 1
			else:
				enemy_count += 1

	# Defeat - all friendly units destroyed
	if friendly_count == 0:
		_end_battle(false)
		return

	# Victory - all enemies destroyed (unless no-win)
	if enemy_count == 0 and not is_no_win:
		_end_battle(true)
		return

	# No-win scenario - check survival time
	if is_no_win and objective_time_limit > 0:
		if battle_time >= objective_time_limit:
			_end_battle(true)  # Survived!

func _end_battle(victory: bool) -> void:
	if victory:
		state = BattleState.VICTORY
		print("[Battle] VICTORY!")
	else:
		state = BattleState.DEFEAT
		print("[Battle] DEFEAT!")

	var result = {
		"victory": victory,
		"time": battle_time,
		"casualties": _count_casualties()
	}
	battle_ended.emit(result)

func _count_casualties() -> Dictionary:
	# TODO: Track actual casualties
	return {"friendly": 0, "enemy": 0, "civilian": 0}

func _setup_test_battle() -> void:
	# Create a test battle with some units
	mission_name_label.text = "Operation: Test Battle"
	objective_label.text = "Destroy all enemy forces"

	# Spawn friendly units
	for i in range(5):
		var unit = _spawn_unit("player", "Infantry", Vector2(200 + i * 60, 400))
		unit.unit_name = "Alpha %d" % (i + 1)

	for i in range(2):
		var unit = _spawn_unit("player", "Armor", Vector2(200 + i * 80, 500))
		unit.unit_name = "Tank %d" % (i + 1)

	# Spawn enemy units
	for i in range(8):
		var unit = _spawn_unit("enemy", "Infantry", Vector2(1400 + randf_range(-100, 100), 400 + randf_range(-100, 100)))
		unit.unit_name = "Enemy %d" % (i + 1)

	for i in range(3):
		var unit = _spawn_unit("enemy", "Armor", Vector2(1500, 500 + i * 80))
		unit.unit_name = "Enemy Tank %d" % (i + 1)

func _spawn_unit(faction: String, type: String, pos: Vector2) -> Node2D:
	var unit = UnitScene.instantiate()
	unit.faction = faction
	unit.unit_type = type
	unit.position = pos
	units_container.add_child(unit)
	return unit

# UI Callbacks
func _on_pause_pressed() -> void:
	if state == BattleState.ACTIVE:
		state = BattleState.PAUSED
		get_tree().paused = true
	elif state == BattleState.PAUSED:
		state = BattleState.ACTIVE
		get_tree().paused = false

func _on_menu_pressed() -> void:
	get_tree().paused = false
	GameManager.go_to_world_map()

func _on_move_command() -> void:
	command_mode = CommandMode.MOVE
	print("[Battle] Move command selected - click destination")

func _on_attack_command() -> void:
	command_mode = CommandMode.ATTACK
	print("[Battle] Attack command selected - click target")

func _on_defend_command() -> void:
	for unit in selected_units:
		if is_instance_valid(unit):
			unit.set_stance("defend")

func _on_retreat_command() -> void:
	for unit in selected_units:
		if is_instance_valid(unit):
			unit.retreat()
