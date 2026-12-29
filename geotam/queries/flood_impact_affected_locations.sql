WITH catchment AS (SELECT geom
                   FROM scratch
                   WHERE id = %{id})
-- Select all the points within the catchment
            SELECT p.id, ST_AsText(p.geom_p_4326) as geom_p_4326
                FROM catchment c
                         INNER JOIN geotam_points p
                                    ON st_intersects(p.geom_p_4326, c.geom)