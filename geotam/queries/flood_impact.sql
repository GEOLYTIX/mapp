WITH catchment AS (SELECT geom
                   FROM scratch
                   WHERE id = %{id}),
-- Select all the points within the catchment
     points AS (SELECT p.*
                FROM catchment c
                         INNER JOIN geotam_points p
                                    ON st_intersects(p.geom_p_4326, c.geom))
SELECT COUNT(id)                                               AS number_of_points,
       %{days_selected}::integer                               AS days_selected,
       %{month_selected_pretty}::text                          AS month_selected,
       CASE
           WHEN COUNT(id) = 0 THEN 0
           ELSE SUM(CASE %{month_selected}::text
                        WHEN 'jan' THEN jan_daily_dmd
                        WHEN 'feb' THEN feb_daily_dmd
                        WHEN 'mar' THEN mar_daily_dmd
                        WHEN 'apr' THEN apr_daily_dmd
                        WHEN 'may' THEN may_daily_dmd
                        WHEN 'jun' THEN jun_daily_dmd
                        WHEN 'jul' THEN jul_daily_dmd
                        WHEN 'aug' THEN aug_daily_dmd
                        WHEN 'sep' THEN sep_daily_dmd
                        WHEN 'oct' THEN oct_daily_dmd
                        WHEN 'nov' THEN nov_daily_dmd
                        WHEN 'dec' THEN dec_daily_dmd
                    END * %{days_selected}::integer)
       END                                                     AS total_impact
FROM points