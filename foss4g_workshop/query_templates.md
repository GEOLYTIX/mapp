# Query Templates

XYZ/Mapp allows for parameterized queries to be defined as templates to protect against SQL injection.

Let's add the scratch layer from the Getting Started excercise to the belem workspace layers.

We restrict drawing to areas for this layer and make this layer role restricted. Only user logged in user with the "scratch" role will see this layer.

```json
"scratch": {
  "roles": {
    "scratch": true
  },
  "dbs": "NEON",
  "display": true,
  "format": "geojson",
  "table": "scratch",
  "geom": "geom",
  "srid": "4326",
  "qID": "id",
  "draw": {
    "polygon": true,
    "circle_2pt": true,
    "rectangle": true
  },
  "deleteLocation": true,
  "infoj": [
    {
      "type": "geometry",
      "display": true,
      "field": "geom",
      "fieldfx": "ST_asGeoJSON(geom)",
      "dependents": [
        "pin"
      ],
      "edit": {
        "geometry": true,
        "snap": true
      }
    },
    {
      "type": "pin",
      "label": "ST_PointOnSurface",
      "field": "pin",
      "fieldfx": "ARRAY[ST_X(ST_PointOnSurface(geom)),ST_Y(ST_PointOnSurface(geom))]"
    },
    {
      "title": "ID",
      "field": "id",
      "inline": true
    },
    {
      "title": "Notes",
      "field": "notes",
      "type": "textarea",
      "edit": true
    },
    {
      "title": "Likes",
      "query": "likes_sum",
      "run": true,
      "inline": true,
      "nullValue": "0",
      "queryparams": {
        "id": true
      },
      "template": {
        "key": "likes_sum",
        "template": "SELECT COALESCE(SUM(locations.likes), 0) FROM locations JOIN scratch ON ST_INTERSECTS(locations.geom, scratch.geom) WHERE scratch.id = %{id}",
        "value_only": true
      }
    }
  ]
}
```

We added a query entry for `"likes_sum"` with `"run": true` to the infoj entries array (omitting `"field"` because `"value_only": true` returns a scalar value directly). Using `COALESCE(SUM(locations.likes), 0)` together with `"nullValue": "0"` ensures zero likes and polygons containing no locations render `0`.

```SQL
SELECT COALESCE(SUM(locations.likes), 0) FROM locations JOIN scratch ON ST_INTERSECTS(locations.geom, scratch.geom) WHERE scratch.id = %{id};
```

The id from the scratch layer will be provided as query param and substituted in the query template to return a sum of likes for all locations geometries intersecting with the scratch geometry.

![image](https://github.com/user-attachments/assets/8f4b0216-d381-4e08-b236-802e60cff3ae)

