extends Node2D
## Battle map - handles terrain and procedural map generation

signal terrain_generated

const TILE_SIZE = 64
const MAP_WIDTH = 40  # tiles
const MAP_HEIGHT = 25  # tiles

enum TerrainType { GRASS, FOREST, WATER, ROAD, URBAN, MOUNTAIN }

var terrain_data: Array = []

func _ready() -> void:
	_generate_procedural_map()

func _generate_procedural_map() -> void:
	# Initialize terrain array
	terrain_data = []
	for y in range(MAP_HEIGHT):
		var row = []
		for x in range(MAP_WIDTH):
			row.append(TerrainType.GRASS)
		terrain_data.append(row)

	# Add some features
	_add_forests()
	_add_roads()
	_add_urban_areas()

	# Draw the terrain
	_draw_terrain()
	terrain_generated.emit()

func _add_forests() -> void:
	# Add random forest patches
	var num_forests = randi_range(3, 6)
	for i in range(num_forests):
		var cx = randi_range(5, MAP_WIDTH - 5)
		var cy = randi_range(5, MAP_HEIGHT - 5)
		var radius = randi_range(2, 5)

		for y in range(-radius, radius + 1):
			for x in range(-radius, radius + 1):
				if x * x + y * y <= radius * radius:
					var tx = cx + x
					var ty = cy + y
					if tx >= 0 and tx < MAP_WIDTH and ty >= 0 and ty < MAP_HEIGHT:
						if randf() > 0.3:
							terrain_data[ty][tx] = TerrainType.FOREST

func _add_roads() -> void:
	# Add a horizontal road
	var road_y = randi_range(10, MAP_HEIGHT - 10)
	for x in range(MAP_WIDTH):
		terrain_data[road_y][x] = TerrainType.ROAD
		if road_y + 1 < MAP_HEIGHT:
			terrain_data[road_y + 1][x] = TerrainType.ROAD

	# Add a vertical road
	var road_x = randi_range(15, MAP_WIDTH - 15)
	for y in range(MAP_HEIGHT):
		terrain_data[y][road_x] = TerrainType.ROAD
		if road_x + 1 < MAP_WIDTH:
			terrain_data[y][road_x + 1] = TerrainType.ROAD

func _add_urban_areas() -> void:
	# Add urban areas near road intersections
	for y in range(MAP_HEIGHT):
		for x in range(MAP_WIDTH):
			if terrain_data[y][x] == TerrainType.ROAD:
				# Check for intersection
				var is_intersection = false
				if x > 0 and x < MAP_WIDTH - 1 and y > 0 and y < MAP_HEIGHT - 1:
					var horiz = terrain_data[y][x-1] == TerrainType.ROAD and terrain_data[y][x+1] == TerrainType.ROAD
					var vert = terrain_data[y-1][x] == TerrainType.ROAD and terrain_data[y+1][x] == TerrainType.ROAD
					is_intersection = horiz and vert

				if is_intersection:
					# Add buildings around intersection
					for dy in range(-3, 4):
						for dx in range(-3, 4):
							var tx = x + dx
							var ty = y + dy
							if tx >= 0 and tx < MAP_WIDTH and ty >= 0 and ty < MAP_HEIGHT:
								if terrain_data[ty][tx] != TerrainType.ROAD:
									if randf() > 0.4:
										terrain_data[ty][tx] = TerrainType.URBAN

func _draw_terrain() -> void:
	# Draw terrain as colored rectangles
	for y in range(MAP_HEIGHT):
		for x in range(MAP_WIDTH):
			var tile = ColorRect.new()
			tile.size = Vector2(TILE_SIZE - 1, TILE_SIZE - 1)
			tile.position = Vector2(x * TILE_SIZE, y * TILE_SIZE)
			tile.color = _get_terrain_color(terrain_data[y][x])
			$Terrain.add_child(tile)

func _get_terrain_color(terrain: TerrainType) -> Color:
	match terrain:
		TerrainType.GRASS:
			return Color(0.2, 0.5, 0.2)  # Green
		TerrainType.FOREST:
			return Color(0.1, 0.3, 0.1)  # Dark green
		TerrainType.WATER:
			return Color(0.2, 0.3, 0.6)  # Blue
		TerrainType.ROAD:
			return Color(0.4, 0.4, 0.35)  # Gray
		TerrainType.URBAN:
			return Color(0.5, 0.45, 0.4)  # Tan
		TerrainType.MOUNTAIN:
			return Color(0.5, 0.5, 0.5)  # Gray
		_:
			return Color.WHITE

func get_terrain_at(world_pos: Vector2) -> TerrainType:
	var tile_x = int(world_pos.x / TILE_SIZE)
	var tile_y = int(world_pos.y / TILE_SIZE)

	if tile_x >= 0 and tile_x < MAP_WIDTH and tile_y >= 0 and tile_y < MAP_HEIGHT:
		return terrain_data[tile_y][tile_x]
	return TerrainType.GRASS

func get_movement_cost(terrain: TerrainType) -> float:
	match terrain:
		TerrainType.GRASS: return 1.0
		TerrainType.FOREST: return 1.5
		TerrainType.WATER: return 10.0  # Very slow
		TerrainType.ROAD: return 0.7
		TerrainType.URBAN: return 1.2
		TerrainType.MOUNTAIN: return 3.0
		_: return 1.0

func get_cover_bonus(terrain: TerrainType) -> float:
	match terrain:
		TerrainType.GRASS: return 0.0
		TerrainType.FOREST: return 0.3
		TerrainType.WATER: return -0.2  # Exposed
		TerrainType.ROAD: return -0.1
		TerrainType.URBAN: return 0.4
		TerrainType.MOUNTAIN: return 0.5
		_: return 0.0

func get_map_size() -> Vector2:
	return Vector2(MAP_WIDTH * TILE_SIZE, MAP_HEIGHT * TILE_SIZE)
