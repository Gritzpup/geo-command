extends Control
## Battle scene - tactical RTS combat (placeholder for Phase 2)

func _ready() -> void:
	print("[Battle] Scene loaded - Coming in Phase 2")

func _on_back_pressed() -> void:
	GameManager.go_to_world_map()
