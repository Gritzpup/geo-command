extends Control
## World map view - shows global state with nations and conflicts

@onready var game_time_label: Label = $UI/TopBar/HBoxContainer/GameTime
@onready var stability_label: Label = $UI/TopBar/HBoxContainer/GlobalStability
@onready var event_list: VBoxContainer = $UI/EventFeed/VBoxContainer/EventList
@onready var nation_info_panel: PanelContainer = $UI/NationInfoPanel
@onready var conflict_list: VBoxContainer = $UI/ConflictPanel/VBoxContainer/ConflictList
@onready var nations_container: Node2D = $MapContainer/NationsContainer
@onready var conflict_markers: Node2D = $MapContainer/ConflictMarkers

# Nation UI elements
@onready var nation_name_label: Label = $UI/NationInfoPanel/VBoxContainer/NationName
@onready var nation_gov_label: Label = $UI/NationInfoPanel/VBoxContainer/NationGovernment
@onready var nation_stability_label: Label = $UI/NationInfoPanel/VBoxContainer/Stability
@onready var nation_economy_label: Label = $UI/NationInfoPanel/VBoxContainer/Economy
@onready var nation_population_label: Label = $UI/NationInfoPanel/VBoxContainer/Population
@onready var nation_military_label: Label = $UI/NationInfoPanel/VBoxContainer/MilitaryInfo
@onready var tensions_list: VBoxContainer = $UI/NationInfoPanel/VBoxContainer/TensionsList

# Nation positions on the map (simplified for MVP)
const NATION_POSITIONS = {
	"US": Vector2(300, 350),
	"RU": Vector2(1200, 250),
	"CN": Vector2(1400, 400),
	"UA": Vector2(1050, 300),
	"IR": Vector2(1150, 450),
}

var nation_buttons: Dictionary = {}

func _ready() -> void:
	# Connect to world state signals
	WorldState.state_updated.connect(_on_state_updated)
	WorldState.event_added.connect(_on_event_added)
	WorldState.conflict_added.connect(_on_conflict_added)

	# Request initial world state
	NetworkManager.request_world_state()

	# Create nation buttons
	_create_nation_buttons()

	# Initial UI update
	_update_ui()

func _process(_delta: float) -> void:
	# Camera panning with keyboard
	var camera = $MapContainer/Camera2D
	var pan_speed = 500.0 * _delta

	if Input.is_action_pressed("camera_pan_up"):
		camera.position.y -= pan_speed
	if Input.is_action_pressed("camera_pan_down"):
		camera.position.y += pan_speed
	if Input.is_action_pressed("camera_pan_left"):
		camera.position.x -= pan_speed
	if Input.is_action_pressed("camera_pan_right"):
		camera.position.x += pan_speed

func _create_nation_buttons() -> void:
	for nation_id in NATION_POSITIONS:
		var button = Button.new()
		button.custom_minimum_size = Vector2(100, 40)
		button.position = NATION_POSITIONS[nation_id]
		button.text = nation_id
		button.pressed.connect(_on_nation_clicked.bind(nation_id))
		nations_container.add_child(button)
		nation_buttons[nation_id] = button

func _update_ui() -> void:
	# Update time and stability
	game_time_label.text = "Game Time: " + WorldState.game_time
	stability_label.text = "Global Stability: %.0f%%" % WorldState.global_stability

	# Update nation buttons with colors and status
	for nation_id in nation_buttons:
		var button = nation_buttons[nation_id]
		var nation = WorldState.get_nation(nation_id)
		if nation:
			button.text = nation.name
			# Color based on war status
			if WorldState.is_nation_at_war(nation_id):
				button.modulate = Color.RED
			else:
				button.modulate = Color.WHITE

	# Update conflict list
	_update_conflict_list()

func _update_conflict_list() -> void:
	# Clear existing
	for child in conflict_list.get_children():
		child.queue_free()

	# Add conflicts
	for conflict in WorldState.conflicts:
		var conflict_item = _create_conflict_item(conflict)
		conflict_list.add_child(conflict_item)

func _create_conflict_item(conflict: Dictionary) -> Control:
	var hbox = HBoxContainer.new()

	var name_label = Label.new()
	name_label.text = conflict.get("name", "Unknown Conflict")
	name_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	hbox.add_child(name_label)

	var intensity_label = Label.new()
	var intensity = conflict.get("intensity", 0)
	intensity_label.text = "Intensity: %d/10" % intensity
	if intensity >= 8:
		intensity_label.modulate = Color.RED
	elif intensity >= 5:
		intensity_label.modulate = Color.ORANGE
	hbox.add_child(intensity_label)

	var join_button = Button.new()
	join_button.text = "Join"
	join_button.pressed.connect(_on_join_conflict.bind(conflict.get("id", "")))
	hbox.add_child(join_button)

	return hbox

func _on_state_updated() -> void:
	_update_ui()

func _on_event_added(event: Dictionary) -> void:
	# Add event to feed
	var event_label = Label.new()
	var headline = event.get("headline", "Unknown event")
	var severity = event.get("severity", 1)

	event_label.text = headline
	event_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	event_label.custom_minimum_size = Vector2(300, 0)

	# Color by severity
	if severity >= 8:
		event_label.modulate = Color.RED
	elif severity >= 5:
		event_label.modulate = Color.ORANGE
	else:
		event_label.modulate = Color.WHITE

	# Insert at top
	event_list.add_child(event_label)
	event_list.move_child(event_label, 0)

	# Limit event list
	while event_list.get_child_count() > 20:
		event_list.get_child(event_list.get_child_count() - 1).queue_free()

func _on_conflict_added(conflict: Dictionary) -> void:
	_update_conflict_list()

	# Add conflict marker on map
	var marker = ColorRect.new()
	marker.color = Color.RED
	marker.custom_minimum_size = Vector2(20, 20)

	var location = conflict.get("location", {})
	var country = location.get("country", "")
	if country in NATION_POSITIONS:
		marker.position = NATION_POSITIONS[country] + Vector2(50, 0)

	conflict_markers.add_child(marker)

func _on_nation_clicked(nation_id: String) -> void:
	var nation = WorldState.get_nation(nation_id)
	if not nation:
		return

	# Update nation info panel
	nation_name_label.text = nation.name
	nation_gov_label.text = "Government: " + nation.government
	nation_stability_label.text = "Stability: %.0f%%" % nation.stability
	nation_economy_label.text = "Economy: %.0f%%" % nation.economy
	nation_population_label.text = "Population: %.1fM" % nation.population

	# Military info
	var mil = nation.military
	nation_military_label.text = "Infantry: %d\nArmor: %d\nAir: %d\nNaval: %d" % [
		mil.get("infantry", 0),
		mil.get("armor", 0),
		mil.get("air", 0),
		mil.get("naval", 0)
	]

	# Update tensions list
	for child in tensions_list.get_children():
		child.queue_free()

	for tension in WorldState.tensions:
		var a = tension.get("nationA", "")
		var b = tension.get("nationB", "")
		if a == nation_id or b == nation_id:
			var other = b if a == nation_id else a
			var level = tension.get("level", 0)

			var tension_label = Label.new()
			tension_label.text = "%s: %.0f%%" % [other, level]
			if level >= 80:
				tension_label.modulate = Color.RED
			elif level >= 50:
				tension_label.modulate = Color.ORANGE
			tensions_list.add_child(tension_label)

	# Show panel
	nation_info_panel.visible = true
	GameManager.select_nation(nation_id)

func _on_join_conflict(conflict_id: String) -> void:
	GameManager.select_conflict(conflict_id)
	# TODO: Open battle/briefing selection
	print("Join conflict: ", conflict_id)

func _on_back_pressed() -> void:
	GameManager.go_to_main_menu()

func _on_close_nation_info() -> void:
	nation_info_panel.visible = false
