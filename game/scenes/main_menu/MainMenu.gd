extends Control
## Main menu screen

@onready var connection_status: Label = $ConnectionStatus
@onready var start_button: Button = $VBoxContainer/StartButton

func _ready() -> void:
	# Connect to network signals
	NetworkManager.connected.connect(_on_connected)
	NetworkManager.disconnected.connect(_on_disconnected)
	NetworkManager.connection_error.connect(_on_connection_error)

	# Start connection attempt
	NetworkManager.connect_to_server()

	# Update UI based on current connection state
	_update_connection_ui()

func _update_connection_ui() -> void:
	if NetworkManager.is_connected():
		connection_status.text = "Connected to server"
		connection_status.modulate = Color.GREEN
		start_button.disabled = false
	else:
		connection_status.text = "Connecting to server..."
		connection_status.modulate = Color.YELLOW
		start_button.disabled = true

func _on_connected() -> void:
	connection_status.text = "Connected to server"
	connection_status.modulate = Color.GREEN
	start_button.disabled = false

func _on_disconnected() -> void:
	connection_status.text = "Disconnected - Reconnecting..."
	connection_status.modulate = Color.RED
	start_button.disabled = true

func _on_connection_error(error: String) -> void:
	connection_status.text = "Connection error: " + error
	connection_status.modulate = Color.RED
	start_button.disabled = true

func _on_start_pressed() -> void:
	if NetworkManager.is_connected():
		GameManager.go_to_world_map()

func _on_settings_pressed() -> void:
	# TODO: Open settings menu
	print("Settings not implemented yet")

func _on_quit_pressed() -> void:
	get_tree().quit()
