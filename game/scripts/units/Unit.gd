extends CharacterBody2D
## Base unit class for all combat units

signal unit_died(unit: Node2D)
signal unit_damaged(unit: Node2D, damage: float)
signal unit_attacked(attacker: Node2D, target: Node2D)

enum UnitState { IDLE, MOVING, ATTACKING, DEFENDING, RETREATING, DEAD }
enum Stance { AGGRESSIVE, DEFENSIVE, HOLD_FIRE }

@export var unit_name: String = "Unit"
@export var unit_type: String = "Infantry"  # Infantry, Armor, Artillery, Air
@export var faction: String = "player"  # player, enemy

# Stats
@export var max_health: float = 100.0
@export var health: float = 100.0
@export var max_morale: float = 100.0
@export var morale: float = 100.0
@export var move_speed: float = 150.0
@export var attack_damage: float = 15.0
@export var attack_range: float = 200.0
@export var attack_cooldown: float = 1.0
@export var armor: float = 0.0
@export var sight_range: float = 300.0

# State
var state: UnitState = UnitState.IDLE
var stance: Stance = Stance.AGGRESSIVE
var is_selected: bool = false
var current_target: Node2D = null
var move_target: Vector2 = Vector2.ZERO
var is_attack_move: bool = false

# Components
@onready var sprite: Sprite2D = $Sprite
@onready var selection_ring: Sprite2D = $SelectionRing
@onready var health_bar: ProgressBar = $HealthBar
@onready var attack_timer: Timer = $AttackTimer
@onready var collision_shape: CollisionShape2D = $CollisionShape2D

# Unit type stats
const UNIT_STATS = {
	"Infantry": {
		"health": 100, "speed": 120, "damage": 12, "range": 150,
		"cooldown": 1.0, "armor": 0, "color": Color.DARK_GREEN, "size": 15
	},
	"Armor": {
		"health": 300, "speed": 80, "damage": 40, "range": 250,
		"cooldown": 2.5, "armor": 30, "color": Color.DARK_GRAY, "size": 25
	},
	"Artillery": {
		"health": 80, "speed": 60, "damage": 60, "range": 500,
		"cooldown": 4.0, "armor": 5, "color": Color.OLIVE, "size": 20
	},
	"Air": {
		"health": 150, "speed": 200, "damage": 25, "range": 300,
		"cooldown": 1.5, "armor": 10, "color": Color.SKY_BLUE, "size": 20
	}
}

func _ready() -> void:
	_apply_unit_type_stats()
	_setup_visuals()
	attack_timer.wait_time = attack_cooldown

func _apply_unit_type_stats() -> void:
	if unit_type in UNIT_STATS:
		var stats = UNIT_STATS[unit_type]
		max_health = stats["health"]
		health = max_health
		move_speed = stats["speed"]
		attack_damage = stats["damage"]
		attack_range = stats["range"]
		attack_cooldown = stats["cooldown"]
		armor = stats["armor"]

func _setup_visuals() -> void:
	# Create simple colored rectangle as sprite
	var texture = _create_unit_texture()
	sprite.texture = texture

	# Create selection ring texture
	var ring_texture = _create_ring_texture()
	selection_ring.texture = ring_texture

	# Set faction color
	if faction == "enemy":
		sprite.modulate = Color.INDIAN_RED
	else:
		sprite.modulate = Color.FOREST_GREEN

	# Setup collision
	var shape = CircleShape2D.new()
	shape.radius = UNIT_STATS.get(unit_type, {"size": 15})["size"]
	collision_shape.shape = shape

func _create_unit_texture() -> ImageTexture:
	var size = UNIT_STATS.get(unit_type, {"size": 15})["size"] * 2
	var image = Image.create(size, size, false, Image.FORMAT_RGBA8)
	var color = UNIT_STATS.get(unit_type, {"color": Color.WHITE})["color"]

	# Draw unit shape based on type
	for y in range(size):
		for x in range(size):
			var dist = Vector2(x - size/2.0, y - size/2.0).length()
			if dist < size / 2.0 - 2:
				image.set_pixel(x, y, color)
			elif dist < size / 2.0:
				image.set_pixel(x, y, Color.BLACK)

	var texture = ImageTexture.create_from_image(image)
	return texture

func _create_ring_texture() -> ImageTexture:
	var size = 64
	var image = Image.create(size, size, false, Image.FORMAT_RGBA8)

	for y in range(size):
		for x in range(size):
			var dist = Vector2(x - size/2.0, y - size/2.0).length()
			if dist > size / 2.0 - 4 and dist < size / 2.0:
				image.set_pixel(x, y, Color.WHITE)

	return ImageTexture.create_from_image(image)

func _physics_process(delta: float) -> void:
	if state == UnitState.DEAD:
		return

	# Update health bar
	health_bar.value = (health / max_health) * 100

	match state:
		UnitState.MOVING:
			_process_movement(delta)
		UnitState.ATTACKING:
			_process_combat(delta)
		UnitState.IDLE:
			_process_idle(delta)
		UnitState.DEFENDING:
			_process_defending(delta)
		UnitState.RETREATING:
			_process_retreat(delta)

func _process_movement(delta: float) -> void:
	var direction = (move_target - position).normalized()
	var distance = position.distance_to(move_target)

	if distance < 10:
		state = UnitState.IDLE
		velocity = Vector2.ZERO

		# If attack-moving, look for targets
		if is_attack_move:
			var target = _find_nearest_enemy()
			if target:
				attack_target(target)
	else:
		velocity = direction * move_speed
		move_and_slide()

		# While moving, check for enemies if aggressive
		if stance == Stance.AGGRESSIVE and is_attack_move:
			var target = _find_nearest_enemy()
			if target and position.distance_to(target.position) <= attack_range:
				attack_target(target)

func _process_combat(delta: float) -> void:
	if not is_instance_valid(current_target) or current_target.health <= 0:
		current_target = null
		state = UnitState.IDLE
		return

	var distance = position.distance_to(current_target.position)

	# Move closer if out of range
	if distance > attack_range:
		var direction = (current_target.position - position).normalized()
		velocity = direction * move_speed
		move_and_slide()
	else:
		velocity = Vector2.ZERO
		# Attack if timer is ready
		if attack_timer.is_stopped():
			_perform_attack()
			attack_timer.start()

func _process_idle(delta: float) -> void:
	# Auto-acquire targets if aggressive
	if stance == Stance.AGGRESSIVE:
		var target = _find_nearest_enemy()
		if target and position.distance_to(target.position) <= sight_range:
			attack_target(target)

func _process_defending(delta: float) -> void:
	# Only engage enemies that come within range
	var target = _find_nearest_enemy()
	if target and position.distance_to(target.position) <= attack_range:
		if attack_timer.is_stopped():
			current_target = target
			_perform_attack()
			attack_timer.start()

func _process_retreat(delta: float) -> void:
	# Move away from enemies
	var nearest_enemy = _find_nearest_enemy()
	if nearest_enemy:
		var away_dir = (position - nearest_enemy.position).normalized()
		velocity = away_dir * move_speed
		move_and_slide()
	else:
		state = UnitState.IDLE

func _find_nearest_enemy() -> Node2D:
	var nearest = null
	var nearest_dist = INF
	var parent = get_parent()

	if not parent:
		return null

	for unit in parent.get_children():
		if unit == self:
			continue
		if not unit.has_method("take_damage"):
			continue
		if unit.faction == faction:
			continue
		if unit.health <= 0:
			continue

		var dist = position.distance_to(unit.position)
		if dist < nearest_dist:
			nearest_dist = dist
			nearest = unit

	return nearest

func _perform_attack() -> void:
	if not is_instance_valid(current_target):
		return

	# Calculate damage with armor reduction
	var damage = attack_damage
	var target_armor = current_target.armor if current_target.has_method("take_damage") else 0
	damage = damage * (1.0 - (target_armor / 100.0))

	current_target.take_damage(damage, self)
	unit_attacked.emit(self, current_target)

	# Visual feedback - flash
	sprite.modulate = Color.WHITE
	await get_tree().create_timer(0.1).timeout
	if faction == "enemy":
		sprite.modulate = Color.INDIAN_RED
	else:
		sprite.modulate = Color.FOREST_GREEN

func take_damage(damage: float, attacker: Node2D = null) -> void:
	if state == UnitState.DEAD:
		return

	health -= damage
	unit_damaged.emit(self, damage)

	# Morale damage
	morale -= damage * 0.3
	morale = max(0, morale)

	# Flash red
	sprite.modulate = Color.RED
	await get_tree().create_timer(0.1).timeout

	if health <= 0:
		_die()
	else:
		if faction == "enemy":
			sprite.modulate = Color.INDIAN_RED
		else:
			sprite.modulate = Color.FOREST_GREEN

		# Auto-retaliate if not already attacking
		if attacker and state == UnitState.IDLE and stance != Stance.HOLD_FIRE:
			attack_target(attacker)

func _die() -> void:
	state = UnitState.DEAD
	health = 0
	unit_died.emit(self)

	# Death animation
	var tween = create_tween()
	tween.tween_property(self, "modulate", Color(1, 1, 1, 0), 0.5)
	tween.tween_callback(queue_free)

# Commands
func move_to(target: Vector2) -> void:
	move_target = target
	state = UnitState.MOVING
	is_attack_move = false
	current_target = null

func attack_move_to(target: Vector2) -> void:
	move_target = target
	state = UnitState.MOVING
	is_attack_move = true

func attack_target(target: Node2D) -> void:
	current_target = target
	state = UnitState.ATTACKING

func set_stance(new_stance: String) -> void:
	match new_stance:
		"aggressive":
			stance = Stance.AGGRESSIVE
		"defensive":
			stance = Stance.DEFENSIVE
		"defend":
			stance = Stance.DEFENSIVE
			state = UnitState.DEFENDING
		"hold":
			stance = Stance.HOLD_FIRE
		_:
			stance = Stance.AGGRESSIVE

func retreat() -> void:
	state = UnitState.RETREATING
	current_target = null

func set_selected(selected: bool) -> void:
	is_selected = selected
	selection_ring.visible = selected

func _on_attack_timer_timeout() -> void:
	pass  # Timer just controls attack rate
