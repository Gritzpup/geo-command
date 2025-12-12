extends Node
## AI Commander - controls enemy forces with tactical intelligence
class_name AICommander

enum AIBehavior { AGGRESSIVE, DEFENSIVE, BALANCED, GUERRILLA }
enum TacticalState { ATTACKING, DEFENDING, FLANKING, RETREATING, REGROUPING }

@export var faction: String = "enemy"
@export var behavior: AIBehavior = AIBehavior.BALANCED
@export var decision_interval: float = 2.0  # Seconds between tactical decisions
@export var aggression: float = 0.6  # 0-1, higher = more aggressive

var units_container: Node2D
var tactical_state: TacticalState = TacticalState.ATTACKING
var decision_timer: float = 0.0
var rally_point: Vector2 = Vector2.ZERO
var primary_target: Node2D = null

# Tactical groups
var assault_group: Array = []
var defense_group: Array = []
var flanking_group: Array = []

func _ready() -> void:
	decision_timer = randf_range(0, decision_interval)  # Stagger initial decision

func initialize(container: Node2D, ai_faction: String = "enemy") -> void:
	units_container = container
	faction = ai_faction
	_assign_units_to_groups()

func _process(delta: float) -> void:
	if not units_container:
		return

	decision_timer -= delta
	if decision_timer <= 0:
		decision_timer = decision_interval
		_make_tactical_decision()
		_execute_orders()

func _assign_units_to_groups() -> void:
	assault_group.clear()
	defense_group.clear()
	flanking_group.clear()

	var my_units = _get_my_units()
	if my_units.is_empty():
		return

	# Assign units based on behavior
	match behavior:
		AIBehavior.AGGRESSIVE:
			# All units attack
			assault_group = my_units.duplicate()

		AIBehavior.DEFENSIVE:
			# 70% defend, 30% counter-attack
			var defense_count = int(my_units.size() * 0.7)
			defense_group = my_units.slice(0, defense_count)
			assault_group = my_units.slice(defense_count)

		AIBehavior.BALANCED:
			# 50% assault, 30% defense, 20% flanking
			var assault_count = int(my_units.size() * 0.5)
			var defense_count = int(my_units.size() * 0.3)
			assault_group = my_units.slice(0, assault_count)
			defense_group = my_units.slice(assault_count, assault_count + defense_count)
			flanking_group = my_units.slice(assault_count + defense_count)

		AIBehavior.GUERRILLA:
			# Hit and run - all units flank
			flanking_group = my_units.duplicate()

func _make_tactical_decision() -> void:
	var my_units = _get_my_units()
	var enemy_units = _get_enemy_units()

	if my_units.is_empty():
		return

	# Calculate force ratio
	var my_strength = _calculate_force_strength(my_units)
	var enemy_strength = _calculate_force_strength(enemy_units)
	var force_ratio = my_strength / max(enemy_strength, 1)

	# Decide tactical state based on situation
	if force_ratio > 1.5:
		# We outnumber them - attack
		tactical_state = TacticalState.ATTACKING
	elif force_ratio < 0.5:
		# We're outnumbered - defensive or retreat
		if my_strength < 100:
			tactical_state = TacticalState.RETREATING
		else:
			tactical_state = TacticalState.DEFENDING
	elif force_ratio < 0.8:
		# Slightly outnumbered - flank
		tactical_state = TacticalState.FLANKING
	else:
		# Even forces - based on behavior
		if behavior == AIBehavior.AGGRESSIVE:
			tactical_state = TacticalState.ATTACKING
		elif behavior == AIBehavior.DEFENSIVE:
			tactical_state = TacticalState.DEFENDING
		else:
			tactical_state = TacticalState.ATTACKING if randf() < aggression else TacticalState.FLANKING

	# Check if we need to regroup
	if _should_regroup(my_units):
		tactical_state = TacticalState.REGROUPING

func _execute_orders() -> void:
	match tactical_state:
		TacticalState.ATTACKING:
			_execute_attack()
		TacticalState.DEFENDING:
			_execute_defense()
		TacticalState.FLANKING:
			_execute_flank()
		TacticalState.RETREATING:
			_execute_retreat()
		TacticalState.REGROUPING:
			_execute_regroup()

func _execute_attack() -> void:
	var enemies = _get_enemy_units()
	if enemies.is_empty():
		return

	# Find primary target - weakest or closest
	primary_target = _find_priority_target(enemies)

	# Order assault group to attack
	for unit in assault_group:
		if is_instance_valid(unit) and unit.health > 0:
			if primary_target:
				unit.attack_target(primary_target)

	# Defense group holds position but engages nearby enemies
	for unit in defense_group:
		if is_instance_valid(unit) and unit.health > 0:
			var nearby = _find_nearest_enemy_to(unit, enemies)
			if nearby and unit.position.distance_to(nearby.position) < unit.attack_range * 1.5:
				unit.attack_target(nearby)
			else:
				unit.set_stance("defend")

func _execute_defense() -> void:
	var enemies = _get_enemy_units()

	# All units defend their positions
	for unit in _get_my_units():
		if is_instance_valid(unit) and unit.health > 0:
			unit.set_stance("defend")

			# Counter-attack if enemy is very close
			var nearby = _find_nearest_enemy_to(unit, enemies)
			if nearby and unit.position.distance_to(nearby.position) < unit.attack_range:
				unit.attack_target(nearby)

func _execute_flank() -> void:
	var enemies = _get_enemy_units()
	if enemies.is_empty():
		return

	# Calculate enemy center
	var enemy_center = Vector2.ZERO
	for enemy in enemies:
		enemy_center += enemy.position
	enemy_center /= enemies.size()

	# Assault group attacks from front
	for unit in assault_group:
		if is_instance_valid(unit) and unit.health > 0:
			var target = _find_nearest_enemy_to(unit, enemies)
			if target:
				unit.attack_target(target)

	# Flanking group circles around
	for i in range(flanking_group.size()):
		var unit = flanking_group[i]
		if is_instance_valid(unit) and unit.health > 0:
			var angle = TAU * (float(i) / flanking_group.size()) + PI / 4
			var flank_offset = Vector2(cos(angle), sin(angle)) * 300
			var flank_pos = enemy_center + flank_offset

			# Move to flank position then attack
			if unit.position.distance_to(flank_pos) > 100:
				unit.move_to(flank_pos)
			else:
				var target = _find_nearest_enemy_to(unit, enemies)
				if target:
					unit.attack_target(target)

func _execute_retreat() -> void:
	var my_units = _get_my_units()
	var enemies = _get_enemy_units()

	if enemies.is_empty():
		return

	# Calculate retreat direction (away from enemies)
	var enemy_center = Vector2.ZERO
	for enemy in enemies:
		enemy_center += enemy.position
	enemy_center /= enemies.size()

	for unit in my_units:
		if is_instance_valid(unit) and unit.health > 0:
			unit.retreat()

func _execute_regroup() -> void:
	var my_units = _get_my_units()
	if my_units.is_empty():
		return

	# Calculate center of our forces
	var center = Vector2.ZERO
	for unit in my_units:
		center += unit.position
	center /= my_units.size()

	rally_point = center

	# Move scattered units toward rally point
	for unit in my_units:
		if is_instance_valid(unit) and unit.health > 0:
			if unit.position.distance_to(rally_point) > 150:
				unit.move_to(rally_point + Vector2(randf_range(-50, 50), randf_range(-50, 50)))

func _get_my_units() -> Array:
	var units = []
	if not units_container:
		return units

	for child in units_container.get_children():
		if child.has_method("take_damage") and child.faction == faction and child.health > 0:
			units.append(child)
	return units

func _get_enemy_units() -> Array:
	var units = []
	if not units_container:
		return units

	for child in units_container.get_children():
		if child.has_method("take_damage") and child.faction != faction and child.health > 0:
			units.append(child)
	return units

func _calculate_force_strength(units: Array) -> float:
	var strength = 0.0
	for unit in units:
		if is_instance_valid(unit):
			# Weighted by health and unit type
			var type_mult = 1.0
			match unit.unit_type:
				"Armor": type_mult = 3.0
				"Artillery": type_mult = 2.5
				"Air": type_mult = 2.0
				"Infantry": type_mult = 1.0
			strength += (unit.health / 100.0) * type_mult * 100
	return strength

func _find_priority_target(enemies: Array) -> Node2D:
	if enemies.is_empty():
		return null

	# Priority: low health > high threat (armor/artillery) > closest
	var best_target = null
	var best_score = -INF

	for enemy in enemies:
		if not is_instance_valid(enemy):
			continue

		var score = 0.0

		# Low health bonus
		score += (100 - enemy.health) * 2

		# High value target bonus
		match enemy.unit_type:
			"Artillery": score += 50
			"Armor": score += 30
			"Air": score += 20

		if score > best_score:
			best_score = score
			best_target = enemy

	return best_target

func _find_nearest_enemy_to(unit: Node2D, enemies: Array) -> Node2D:
	var nearest = null
	var nearest_dist = INF

	for enemy in enemies:
		if is_instance_valid(enemy):
			var dist = unit.position.distance_to(enemy.position)
			if dist < nearest_dist:
				nearest_dist = dist
				nearest = enemy

	return nearest

func _should_regroup(my_units: Array) -> bool:
	if my_units.size() < 2:
		return false

	# Check if units are too spread out
	var center = Vector2.ZERO
	for unit in my_units:
		center += unit.position
	center /= my_units.size()

	var max_dist = 0.0
	for unit in my_units:
		max_dist = max(max_dist, unit.position.distance_to(center))

	return max_dist > 500  # Regroup if spread more than 500 pixels
