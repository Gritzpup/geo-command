extends Node
## WebSocket connection manager for game server communication

signal connected
signal disconnected
signal connection_error(error: String)
signal message_received(type: String, payload: Dictionary)
signal world_state_updated(state: Dictionary)
signal event_occurred(event: Dictionary)
signal conflict_started(conflict: Dictionary)

const SERVER_URL = "ws://localhost:4850"
const RECONNECT_DELAY = 5.0

var socket: WebSocketPeer = WebSocketPeer.new()
var _connected: bool = false
var _player_id: String = ""
var _reconnect_timer: float = 0.0

func _ready() -> void:
	print("[NetworkManager] Initialized")

func _process(delta: float) -> void:
	socket.poll()

	var state = socket.get_ready_state()

	match state:
		WebSocketPeer.STATE_OPEN:
			if not _connected:
				_connected = true
				connected.emit()
				print("[NetworkManager] Connected to server")

			# Process incoming messages
			while socket.get_available_packet_count() > 0:
				var packet = socket.get_packet()
				_handle_packet(packet)

		WebSocketPeer.STATE_CLOSING:
			pass

		WebSocketPeer.STATE_CLOSED:
			if _connected:
				_connected = false
				disconnected.emit()
				print("[NetworkManager] Disconnected from server")

			# Attempt reconnect
			_reconnect_timer += delta
			if _reconnect_timer >= RECONNECT_DELAY:
				_reconnect_timer = 0.0
				connect_to_server()

func connect_to_server(url: String = SERVER_URL) -> void:
	print("[NetworkManager] Connecting to: ", url)
	var err = socket.connect_to_url(url)
	if err != OK:
		connection_error.emit("Failed to initiate connection")
		print("[NetworkManager] Connection error: ", err)

func disconnect_from_server() -> void:
	socket.close()

func is_connected() -> bool:
	return _connected

func get_player_id() -> String:
	return _player_id

## Send a message to the server
func send_message(type: String, payload: Dictionary = {}) -> void:
	if not _connected:
		print("[NetworkManager] Cannot send - not connected")
		return

	var message = {
		"type": type,
		"payload": payload,
		"timestamp": Time.get_unix_time_from_system() * 1000
	}

	var json = JSON.stringify(message)
	socket.send_text(json)

## Join the game lobby
func join_lobby(player_name: String) -> void:
	send_message("JOIN_LOBBY", {"playerName": player_name})

## Request full world state
func request_world_state() -> void:
	send_message("REQUEST_WORLD_STATE", {"fullState": true})

## Request battle list
func request_battle_list() -> void:
	send_message("REQUEST_BATTLE_LIST", {"includeAI": true})

## Join a battle
func join_battle(battle_id: String, side: String) -> void:
	send_message("JOIN_BATTLE", {"battleId": battle_id, "side": side})

## Leave current battle
func leave_battle(battle_id: String) -> void:
	send_message("LEAVE_BATTLE", {"battleId": battle_id})

## Send unit command
func send_unit_command(battle_id: String, unit_ids: Array, command: String, target) -> void:
	send_message("UNIT_COMMAND", {
		"battleId": battle_id,
		"unitIds": unit_ids,
		"command": command,
		"target": target
	})

## Handle incoming packet
func _handle_packet(packet: PackedByteArray) -> void:
	var json_string = packet.get_string_from_utf8()
	var json = JSON.new()
	var error = json.parse(json_string)

	if error != OK:
		print("[NetworkManager] JSON parse error: ", json.get_error_message())
		return

	var message = json.get_data()
	var type = message.get("type", "")
	var payload = message.get("payload", {})

	# Emit generic message signal
	message_received.emit(type, payload)

	# Handle specific message types
	match type:
		"WELCOME":
			_player_id = payload.get("playerId", "")
			print("[NetworkManager] Welcome! Player ID: ", _player_id)
			# Auto-join lobby
			join_lobby(GameManager.player_name)

		"WORLD_STATE_UPDATE":
			var state = payload.get("state", {})
			world_state_updated.emit(state)
			WorldState.update_from_server(state)

		"EVENT_OCCURRED":
			var event = payload.get("event", {})
			event_occurred.emit(event)
			WorldState.add_event(event)

		"CONFLICT_STARTED":
			var conflict = payload.get("conflict", {})
			conflict_started.emit(conflict)
			WorldState.add_conflict(conflict)

		"PONG":
			pass  # Latency tracking could go here

		"ERROR":
			var code = payload.get("code", "UNKNOWN")
			var msg = payload.get("message", "Unknown error")
			print("[NetworkManager] Server error: ", code, " - ", msg)
