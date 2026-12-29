WITH catchment AS (SELECT geom
                   FROM scratch
                   WHERE id = %{id}),
-- Select all the points within the catchment
     points AS (SELECT p.*
                FROM catchment c
                         INNER JOIN geotam_points p
                                    ON st_intersects(p.geom_p_4326, c.geom))
SELECT COUNT(id)                                               AS number_of_points,
       ${days_selected}                                        AS days_selected,
       '${month_selected_pretty}'                              AS month_selected,
       CASE
           WHEN COUNT(id) = 0 THEN 0
           ELSE SUM(${month_selected}_daily_dmd * ${days_selected})
       END                                                     AS total_impact
FROM points