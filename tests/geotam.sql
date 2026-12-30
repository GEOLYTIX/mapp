-- Portable PostGIS regression test for GEOTAM G1, G6, G7, G8, G9, and G10 fixes.
-- Run from the repository root against an EMPTY scratch PostGIS database:
--   psql -f tests/geotam.sql
-- Creates temp tables and tables in a geodata schema, all rolled back at the end.
-- Never run this on a database which already has a geodata schema.

\set ON_ERROR_STOP on
BEGIN;

\set flood_impact_sql `cat geotam/queries/flood_impact.sql`
\set flood_locations_sql `cat geotam/queries/flood_impact_affected_locations.sql`
\set ownership_sql `cat geotam/output_area/queries/ownership.sql`
\set social_sql `cat geotam/output_area/queries/social.sql`
\set age_sql `cat geotam/output_area/queries/age.sql`
\set property_sql `cat geotam/output_area/queries/property.sql`
\set table_sql `cat geotam/retail_places/queries/table.sql`
\set yoy_sql `cat geotam/retail_places/queries/yoy_change_chart.sql`
\set catchment_sql `cat geotam/output_area/queries/catchment_stats_demographics.sql`

CREATE TEMP TABLE _templates (
    name text PRIMARY KEY,
    body text NOT NULL
);

INSERT INTO _templates VALUES
    ('flood_impact', :'flood_impact_sql'),
    ('flood_locations', :'flood_locations_sql'),
    ('ownership', :'ownership_sql'),
    ('social', :'social_sql'),
    ('age', :'age_sql'),
    ('property', :'property_sql'),
    ('table', :'table_sql'),
    ('yoy', :'yoy_sql'),
    ('catchment', :'catchment_sql');

-- =========================================================================
-- G1: flood_impact.sql & flood_impact_affected_locations.sql
-- =========================================================================

CREATE TEMP TABLE scratch (
    id int PRIMARY KEY,
    geom geometry(Polygon, 4326)
);

INSERT INTO scratch VALUES
    (1, ST_MakeEnvelope(0, 0, 1, 1, 4326)),         -- valid zero-store polygon
    (2, ST_MakeEnvelope(2, 2, 4, 4, 4326)),         -- nonempty (2 stores: 5, 6)
    (3, ST_MakeEnvelope(3, 2, 3.1, 3.1, 4326)),     -- boundary only (store 5 at (3,3))
    (4, ST_MakeEnvelope(6, 6, 8, 8, 4326)),         -- missing demand only (store 7)
    (5, ST_MakeEnvelope(2.5, 2.5, 7.5, 7.5, 4326)), -- mixed known + unknown (5, 6, 7)
    (6, ST_MakeEnvelope(9, 9, 11, 11, 4326));       -- fractional numeric demand (store 8)

-- 1a. Numeric demand column
CREATE TEMP TABLE geotam_points (
    id int PRIMARY KEY,
    geom_p_4326 geometry(Point, 4326),
    jan_daily_dmd numeric,
    feb_daily_dmd numeric,
    mar_daily_dmd numeric,
    apr_daily_dmd numeric,
    may_daily_dmd numeric,
    jun_daily_dmd numeric,
    jul_daily_dmd numeric,
    aug_daily_dmd numeric,
    sep_daily_dmd numeric,
    oct_daily_dmd numeric,
    nov_daily_dmd numeric,
    dec_daily_dmd numeric
);

INSERT INTO geotam_points (id, geom_p_4326, jan_daily_dmd, feb_daily_dmd) VALUES
    (5, ST_SetSRID(ST_Point(3, 3), 4326), 11, 20),
    (6, ST_SetSRID(ST_Point(3.2, 3.8), 4326), 12, 30),
    (7, ST_SetSRID(ST_Point(7, 7), 4326), NULL, NULL),
    (8, ST_SetSRID(ST_Point(10, 10), 4326), 12.5, 15.5);

DO $$
DECLARE
    tpl_summary text;
    tpl_detail  text;
    q_summary   text;
    q_detail    text;
    rec         record;
    detail_cnt  int;
    null_wkt    int;
    bad_wkt     int;
    case_rec    record;
BEGIN
    SELECT body INTO tpl_summary FROM _templates WHERE name = 'flood_impact';
    SELECT body INTO tpl_detail  FROM _templates WHERE name = 'flood_locations';

    -- Expected cases on numeric demand schema (January, 10 days)
    FOR case_rec IN
        SELECT * FROM (VALUES
            (1, 'zero-store (numeric)',     0, 0::numeric,   false),
            (2, 'nonempty (numeric)',       2, 230::numeric, false),
            (3, 'boundary (numeric)',       1, 110::numeric, false),
            (4, 'missing demand (numeric)', 1, NULL::numeric, true),
            (5, 'mixed demand (numeric)',   3, 230::numeric, false),
            (6, 'fractional (numeric)',     1, 125::numeric, false),
            (999, 'nonexistent polygon',    0, 0::numeric,   false)
        ) AS t(poly_id, label, exp_pts, exp_impact, exp_null)
    LOOP
        q_summary := replace(replace(replace(replace(
            tpl_summary,
            '%{id}', case_rec.poly_id::text),
            '%{days_selected}', '10'),
            '%{month_selected_pretty}', '''January'''),
            '%{month_selected}', '''jan''');
        q_detail := replace(tpl_detail, '%{id}', case_rec.poly_id::text);

        EXECUTE q_summary INTO STRICT rec;
        EXECUTE format(
            'SELECT count(*),
                    count(*) FILTER (WHERE id IS NULL OR geom_p_4326 IS NULL),
                    count(*) FILTER (WHERE geom_p_4326 IS NOT NULL AND ST_GeomFromText(geom_p_4326, 4326) IS NULL)
             FROM (%s) d', q_detail
        ) INTO detail_cnt, null_wkt, bad_wkt;

        IF rec.number_of_points IS DISTINCT FROM case_rec.exp_pts THEN
            RAISE EXCEPTION 'G1 %: number_of_points expected %, got %',
                case_rec.label, case_rec.exp_pts, rec.number_of_points;
        END IF;
        IF rec.days_selected IS DISTINCT FROM 10 THEN
            RAISE EXCEPTION 'G1 %: days_selected expected 10, got %',
                case_rec.label, rec.days_selected;
        END IF;
        IF rec.month_selected IS DISTINCT FROM 'January' THEN
            RAISE EXCEPTION 'G1 %: month_selected expected January, got %',
                case_rec.label, rec.month_selected;
        END IF;
        IF case_rec.exp_null THEN
            IF rec.total_impact IS NOT NULL THEN
                RAISE EXCEPTION 'G1 %: total_impact expected NULL, got %',
                    case_rec.label, rec.total_impact;
            END IF;
        ELSE
            IF rec.total_impact IS NULL OR rec.total_impact <> case_rec.exp_impact THEN
                RAISE EXCEPTION 'G1 %: total_impact expected %, got %',
                    case_rec.label, case_rec.exp_impact, rec.total_impact;
            END IF;
        END IF;
        IF detail_cnt <> case_rec.exp_pts OR null_wkt <> 0 OR bad_wkt <> 0 THEN
            RAISE EXCEPTION 'G1 %: detail rows=%, null_wkt=%, bad_wkt=% (expected % drawable)',
                case_rec.label, detail_cnt, null_wkt, bad_wkt, case_rec.exp_pts;
        END IF;
    END LOOP;

    -- Verify alternate month & duration placeholders (February, 5 days on polygon 2)
    q_summary := replace(replace(replace(replace(
        tpl_summary,
        '%{id}', '2'),
        '%{days_selected}', '5'),
        '%{month_selected_pretty}', '''February'''),
        '%{month_selected}', '''feb''');
    EXECUTE q_summary INTO STRICT rec;
    IF rec.number_of_points <> 2 OR rec.days_selected <> 5
       OR rec.month_selected <> 'February' OR rec.total_impact <> 250 THEN
        RAISE EXCEPTION 'G1 alternate month placeholder check failed: %', rec;
    END IF;
END $$;

-- 1b. Integer demand column compatibility
DROP TABLE geotam_points;
CREATE TEMP TABLE geotam_points (
    id int PRIMARY KEY,
    geom_p_4326 geometry(Point, 4326),
    jan_daily_dmd int,
    feb_daily_dmd int,
    mar_daily_dmd int,
    apr_daily_dmd int,
    may_daily_dmd int,
    jun_daily_dmd int,
    jul_daily_dmd int,
    aug_daily_dmd int,
    sep_daily_dmd int,
    oct_daily_dmd int,
    nov_daily_dmd int,
    dec_daily_dmd int
);

INSERT INTO geotam_points (id, geom_p_4326, jan_daily_dmd) VALUES
    (5, ST_SetSRID(ST_Point(3, 3), 4326), 11),
    (6, ST_SetSRID(ST_Point(3.2, 3.8), 4326), 12),
    (7, ST_SetSRID(ST_Point(7, 7), 4326), NULL);

DO $$
DECLARE
    tpl_summary text;
    tpl_detail  text;
    q_summary   text;
    q_detail    text;
    rec         record;
    detail_cnt  int;
    null_wkt    int;
    case_rec    record;
BEGIN
    SELECT body INTO tpl_summary FROM _templates WHERE name = 'flood_impact';
    SELECT body INTO tpl_detail  FROM _templates WHERE name = 'flood_locations';

    FOR case_rec IN
        SELECT * FROM (VALUES
            (1, 'zero-store (int)',     0, 0::bigint,   false),
            (2, 'nonempty (int)',       2, 230::bigint, false),
            (3, 'boundary (int)',       1, 110::bigint, false),
            (4, 'missing demand (int)', 1, NULL::bigint, true)
        ) AS t(poly_id, label, exp_pts, exp_impact, exp_null)
    LOOP
        q_summary := replace(replace(replace(replace(
            tpl_summary,
            '%{id}', case_rec.poly_id::text),
            '%{days_selected}', '10'),
            '%{month_selected_pretty}', '''January'''),
            '%{month_selected}', '''jan''');
        q_detail := replace(tpl_detail, '%{id}', case_rec.poly_id::text);

        EXECUTE q_summary INTO STRICT rec;
        EXECUTE format(
            'SELECT count(*), count(*) FILTER (WHERE id IS NULL OR geom_p_4326 IS NULL) FROM (%s) d',
            q_detail
        ) INTO detail_cnt, null_wkt;

        IF rec.number_of_points IS DISTINCT FROM case_rec.exp_pts THEN
            RAISE EXCEPTION 'G1 %: number_of_points expected %, got %',
                case_rec.label, case_rec.exp_pts, rec.number_of_points;
        END IF;
        IF case_rec.exp_null THEN
            IF rec.total_impact IS NOT NULL THEN
                RAISE EXCEPTION 'G1 %: total_impact expected NULL, got %',
                    case_rec.label, rec.total_impact;
            END IF;
        ELSE
            IF rec.total_impact IS NULL OR rec.total_impact <> case_rec.exp_impact THEN
                RAISE EXCEPTION 'G1 %: total_impact expected %, got %',
                    case_rec.label, case_rec.exp_impact, rec.total_impact;
            END IF;
        END IF;
        IF detail_cnt <> case_rec.exp_pts OR null_wkt <> 0 THEN
            RAISE EXCEPTION 'G1 %: detail rows=%, null_wkt=% (expected %)',
                case_rec.label, detail_cnt, null_wkt, case_rec.exp_pts;
        END IF;
    END LOOP;
END $$;

-- =========================================================================
-- G6: output_area/queries/ownership.sql
-- =========================================================================

CREATE TEMP TABLE homes_int (
    id int PRIMARY KEY,
    dwelling_ownhome int,
    dwelling_socialrented int,
    dwelling_privaterented int,
    dwelling_rentfree int
);

INSERT INTO homes_int VALUES
    (1, 50, 25, 20, 5), -- standard integer shares -> [50, 25, 20, 5]
    (2, 1, 2, 0, 0),    -- rounding check -> [33, 67, 0, 0]
    (3, 0, 0, 0, 0);    -- zero denominator -> no row

CREATE TEMP TABLE homes_num AS
SELECT
    id,
    dwelling_ownhome::numeric       AS dwelling_ownhome,
    dwelling_socialrented::numeric  AS dwelling_socialrented,
    dwelling_privaterented::numeric AS dwelling_privaterented,
    dwelling_rentfree::numeric      AS dwelling_rentfree
FROM homes_int;

INSERT INTO homes_num VALUES
    (4, 0.50, 0.25, 0.20, 0.05), -- fractional numeric proportions -> [50, 25, 20, 5]
    (5, 0.00, 0.00, 0.00, 0.00); -- scaled numeric zero denominator -> no row

DO $$
DECLARE
    tpl_own   text;
    q_own     text;
    rec       record;
    got_data  jsonb;
    row_cnt   int;
    exp_labels text[] := ARRAY['Own Home', 'Social Rented', 'Private Rented', 'Rent Free'];
    case_rec  record;
BEGIN
    SELECT body INTO tpl_own FROM _templates WHERE name = 'ownership';

    FOR case_rec IN
        SELECT * FROM (VALUES
            ('homes_int', 1, 'int shares',           '[50, 25, 20, 5]'::jsonb),
            ('homes_num', 1, 'numeric shares',       '[50, 25, 20, 5]'::jsonb),
            ('homes_int', 2, 'int rounding',         '[33, 67, 0, 0]'::jsonb),
            ('homes_num', 2, 'numeric rounding',     '[33, 67, 0, 0]'::jsonb),
            ('homes_int', 3, 'int zero denom',       NULL::jsonb),
            ('homes_num', 3, 'numeric zero denom',   NULL::jsonb),
            ('homes_num', 4, 'numeric proportions',  '[50, 25, 20, 5]'::jsonb),
            ('homes_num', 5, 'scaled zero denom',    NULL::jsonb)
        ) AS t(tbl, row_id, label, exp_data)
    LOOP
        q_own := replace(replace(tpl_own, '${table}', case_rec.tbl), '%{id}', case_rec.row_id::text);
        EXECUTE q_own INTO rec;
        GET DIAGNOSTICS row_cnt = ROW_COUNT;
        IF row_cnt IS DISTINCT FROM (case_rec.exp_data IS NOT NULL)::int THEN
            RAISE EXCEPTION 'G6 %: unexpected row count %', case_rec.label, row_cnt;
        END IF;
        CONTINUE WHEN row_cnt = 0;


        IF rec.labels IS DISTINCT FROM exp_labels THEN
            RAISE EXCEPTION 'G6 %: labels expected %, got %',
                case_rec.label, exp_labels, rec.labels;
        END IF;

        got_data := (rec.datasets[1])::jsonb -> 'data';
        IF got_data IS DISTINCT FROM case_rec.exp_data THEN
            RAISE EXCEPTION 'G6 %: data expected %, got %',
                case_rec.label, case_rec.exp_data, got_data;
        END IF;
    END LOOP;
END $$;

-- =========================================================================
-- G7: social.sql, age.sql, property.sql, ownership.sql (null buckets & int)
-- =========================================================================

CREATE TEMP TABLE oa_g7_int (
    id int PRIMARY KEY,
    abhrp int, c1hrp int, c2hrp int, dehrp int,
    dwelling_ownhome int, dwelling_socialrented int, dwelling_privaterented int, dwelling_rentfree int,
    housetype_houses int, housetype_flats int, housetype_other int,
    age0to17 int, age18to19 int, age20to24 int, age25to29 int,
    age30to44 int, age45to59 int, age60to74 int, age75plus int
);

INSERT INTO oa_g7_int VALUES
    -- 1: one null bucket per distribution -> no row, the shares are unknown
    (1,
        NULL, 1, 1, 1,
        NULL, 25, 50, 25,
        60, 40, NULL,
        NULL, 10, 10, 10, 20, 20, 20, 10),
    -- 2: all null buckets -> no row
    (2,
        NULL, NULL, NULL, NULL,
        NULL, NULL, NULL, NULL,
        NULL, NULL, NULL,
        NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
    -- 3: all zero buckets -> no row
    (3,
        0, 0, 0, 0,
        0, 0, 0, 0,
        0, 0, 0,
        0, 0, 0, 0, 0, 0, 0, 0),
    -- 4: complete nonzero integer shares (no integer truncation)
    (4,
        50, 25, 20, 5,
        40, 30, 20, 10,
        50, 30, 20,
        20, 5, 5, 10, 20, 20, 10, 10);

DO $$
DECLARE
    tpl       text;
    q         text;
    rec       record;
    got_data  jsonb;
    row_cnt   int;
    case_rec  record;
BEGIN
    FOR case_rec IN
        SELECT * FROM (VALUES
            ('social',    1, 'social single null',      NULL::jsonb),
            ('social',    2, 'social all null',         NULL::jsonb),
            ('social',    3, 'social all zero',         NULL::jsonb),
            ('social',    4, 'social int shares',       '[50, 25, 20, 5]'::jsonb),
            ('ownership', 1, 'ownership single null',   NULL::jsonb),
            ('ownership', 2, 'ownership all null',      NULL::jsonb),
            ('property',  1, 'property single null',    NULL::jsonb),
            ('property',  2, 'property all null',       NULL::jsonb),
            ('property',  3, 'property all zero',       NULL::jsonb),
            ('property',  4, 'property int shares',     '[50, 30, 20]'::jsonb),
            ('age',       1, 'age single null',         NULL::jsonb),
            ('age',       2, 'age all null',            NULL::jsonb),
            ('age',       3, 'age all zero',            NULL::jsonb),
            ('age',       4, 'age int shares',          '[20, 5, 5, 10, 20, 20, 10, 10]'::jsonb)
        ) AS t(tpl_name, row_id, label, exp_data)
    LOOP
        SELECT body INTO tpl FROM _templates WHERE name = case_rec.tpl_name;
        q := replace(replace(tpl, '${table}', 'oa_g7_int'), '%{id}', case_rec.row_id::text);
        EXECUTE q INTO rec;
        GET DIAGNOSTICS row_cnt = ROW_COUNT;
        IF row_cnt IS DISTINCT FROM (case_rec.exp_data IS NOT NULL)::int THEN
            RAISE EXCEPTION 'G7 %: unexpected row count %', case_rec.label, row_cnt;
        END IF;
        CONTINUE WHEN row_cnt = 0;

        got_data := (rec.datasets[1])::jsonb -> 'data';
        IF got_data IS DISTINCT FROM case_rec.exp_data THEN
            RAISE EXCEPTION 'G7 %: expected %, got %',
                case_rec.label, case_rec.exp_data, got_data;
        END IF;
    END LOOP;
END $$;

-- =========================================================================
-- G8: retail_places/queries/table.sql (deterministic ORDER BY before LIMIT)
-- =========================================================================

CREATE SCHEMA IF NOT EXISTS geodata;

CREATE TABLE geodata.uk_glx_geodata_retail_place_updated (
    id int PRIMARY KEY,
    rp_name text,
    rp_type text,
    comp_strgh numeric,
    est_brands int
);

-- Insert 110 rows in scrambled order, including comp_strgh ties, rp_name ties, and NULLs.
INSERT INTO geodata.uk_glx_geodata_retail_place_updated
SELECT
    i AS id,
    CASE
        WHEN i IN (101, 102) THEN 'Tie Name'
        WHEN i = 105 THEN NULL
        ELSE 'Place ' || lpad(i::text, 3, '0')
    END AS rp_name,
    'Town' AS rp_type,
    CASE
        WHEN i IN (101, 102) THEN 99999
        WHEN i = 103 THEN 99999
        WHEN i = 104 THEN 1
        WHEN i = 105 THEN NULL
        ELSE (i * 17) % 1000
    END AS comp_strgh,
    10 AS est_brands
FROM generate_series(1, 110) AS i;

DO $$
DECLARE
    tpl        text;
    q_all      text;
    q_filtered text;
    ids_run1   int[];
    ids_run2   int[];
    cnt        int;
    filtered   int[];
BEGIN
    SELECT body INTO tpl FROM _templates WHERE name = 'table';
    q_all := rtrim(replace(replace(tpl, '${viewport}', ''), '${filter}', ''), E'; \n\t');

    EXECUTE format('SELECT array_agg(id) FROM (%s) t', q_all) INTO ids_run1;
    EXECUTE format('SELECT array_agg(id) FROM (%s) t', q_all) INTO ids_run2;

    cnt := array_length(ids_run1, 1);
    IF cnt IS DISTINCT FROM 99 THEN
        RAISE EXCEPTION 'G8: expected 99 rows, got %', cnt;
    END IF;
    IF ids_run1 IS DISTINCT FROM ids_run2 THEN
        RAISE EXCEPTION 'G8: repeated runs differed: % vs %', ids_run1, ids_run2;
    END IF;
    -- Top 3 have comp_strgh = 99999: 'Place 103' (103) < 'Tie Name' (101) < 'Tie Name' (102)
    IF ids_run1[1:3] IS DISTINCT FROM ARRAY[103, 101, 102] THEN
        RAISE EXCEPTION 'G8: top 3 deterministic tie-break failed, got %', ids_run1[1:3];
    END IF;
    -- Row 105 (NULL comp_strgh) must sort last (outside top 99)
    IF 105 = ANY(ids_run1) THEN
        RAISE EXCEPTION 'G8: NULL comp_strgh row 105 should sort after top 99';
    END IF;

    -- Filtered query returns row 104 even though it fell outside unfiltered top 99
    q_filtered := rtrim(replace(replace(tpl, '${viewport}', ''), '${filter}', 'AND id = 104'), E'; \n\t');
    EXECUTE format('SELECT array_agg(id) FROM (%s) t', q_filtered) INTO filtered;
    IF filtered IS DISTINCT FROM ARRAY[104] THEN
        RAISE EXCEPTION 'G8: filtered lookup for row 104 failed, got %', filtered;
    END IF;
END $$;

-- =========================================================================
-- G9: retail_places/queries/yoy_change_chart.sql (calendar month alignment)
-- =========================================================================

CREATE TABLE geodata.uk_glx_geodata_retail_place_footfall_tracker_mapp (
    rpid int PRIMARY KEY,
    gor text,
    type text,
    json_array jsonb
);

CREATE TABLE geodata.uk_glx_geodata_retail_place_footfall_tracker_aggregate (
    agg_value text PRIMARY KEY,
    json_array jsonb
);

-- Case 1: staggered months (location: Jan+Mar, region: Feb+Mar, type: Jan+Feb+Mar)
INSERT INTO geodata.uk_glx_geodata_retail_place_footfall_tracker_mapp VALUES
    (1, 'region_1', 'city_1', '[
        {"month": "2025-03-01", "yoy": 0.3},
        {"month": "2025-01-01", "yoy": 0.1}
    ]'::jsonb);

INSERT INTO geodata.uk_glx_geodata_retail_place_footfall_tracker_aggregate VALUES
    ('region_1', '[
        {"month": "2025-02-01", "yoy": 0.2},
        {"month": "2025-03-01", "yoy": 0.3}
    ]'::jsonb),
    ('city_1', '[
        {"month": "2025-01-01", "yoy": 0.1},
        {"month": "2025-02-01", "yoy": 0.2},
        {"month": "2025-03-01", "yoy": 0.3}
    ]'::jsonb);

-- Case 2: > 24 months across union (28 months total, location missing last month)
INSERT INTO geodata.uk_glx_geodata_retail_place_footfall_tracker_mapp VALUES
    (2, 'region_28', 'city_28', (
        SELECT jsonb_agg(jsonb_build_object(
            'month', to_char(d, 'YYYY-MM-DD'),
            'yoy', 0.05
        ))
        FROM generate_series(date '2023-01-01', date '2025-03-01', interval '1 month') d
    ));

INSERT INTO geodata.uk_glx_geodata_retail_place_footfall_tracker_aggregate VALUES
    ('region_28', (
        SELECT jsonb_agg(jsonb_build_object(
            'month', to_char(d, 'YYYY-MM-DD'),
            'yoy', 0.10
        ))
        FROM generate_series(date '2023-01-01', date '2025-04-01', interval '1 month') d
    )),
    ('city_28', (
        SELECT jsonb_agg(jsonb_build_object(
            'month', to_char(d, 'YYYY-MM-DD'),
            'yoy', 0.15
        ))
        FROM generate_series(date '2023-01-01', date '2025-04-01', interval '1 month') d
    ));

DO $$
DECLARE
    tpl      text;
    q        text;
    rec      record;
    ds0      jsonb;
    ds1      jsonb;
    ds2      jsonb;
    exp_m    jsonb := '["2025-01-01", "2025-02-01", "2025-03-01"]'::jsonb;
BEGIN
    SELECT body INTO tpl FROM _templates WHERE name = 'yoy';

    -- Case 1: staggered months
    q := replace(tpl, '%{id}', '1');
    EXECUTE q INTO STRICT rec;

    IF rec.labels IS DISTINCT FROM ARRAY['Jan 2025', 'Feb 2025', 'Mar 2025'] THEN
        RAISE EXCEPTION 'G9 case 1: labels mismatch: %', rec.labels;
    END IF;

    ds0 := (rec.datasets[1])::jsonb;
    ds1 := (rec.datasets[2])::jsonb;
    ds2 := (rec.datasets[3])::jsonb;

    IF (ds0 -> 'month') IS DISTINCT FROM exp_m
       OR (ds1 -> 'month') IS DISTINCT FROM exp_m
       OR (ds2 -> 'month') IS DISTINCT FROM exp_m THEN
        RAISE EXCEPTION 'G9 case 1: months not aligned: %, %, %',
            ds0 -> 'month', ds1 -> 'month', ds2 -> 'month';
    END IF;

    IF (ds0 -> 'data') IS DISTINCT FROM '[10.0, null, 30.0]'::jsonb THEN
        RAISE EXCEPTION 'G9 case 1: location data mismatch: %', ds0 -> 'data';
    END IF;
    IF (ds1 -> 'data') IS DISTINCT FROM '[null, 20.0, 30.0]'::jsonb THEN
        RAISE EXCEPTION 'G9 case 1: region data mismatch: %', ds1 -> 'data';
    END IF;
    IF (ds2 -> 'data') IS DISTINCT FROM '[10.0, 20.0, 30.0]'::jsonb THEN
        RAISE EXCEPTION 'G9 case 1: rp_type data mismatch: %', ds2 -> 'data';
    END IF;

    -- Case 2: 28 months capped to latest 24 (2023-05-01..2025-04-01)
    q := replace(tpl, '%{id}', '2');
    EXECUTE q INTO STRICT rec;

    IF array_length(rec.labels, 1) IS DISTINCT FROM 24 THEN
        RAISE EXCEPTION 'G9 case 2: expected 24 labels, got %', array_length(rec.labels, 1);
    END IF;
    IF rec.labels[1] <> 'May 2023' OR rec.labels[24] <> 'Apr 2025' THEN
        RAISE EXCEPTION 'G9 case 2: unexpected window %..%', rec.labels[1], rec.labels[24];
    END IF;

    ds0 := (rec.datasets[1])::jsonb;
    ds1 := (rec.datasets[2])::jsonb;
    ds2 := (rec.datasets[3])::jsonb;

    IF jsonb_array_length(ds0 -> 'data') <> 24
       OR jsonb_array_length(ds1 -> 'data') <> 24
       OR jsonb_array_length(ds2 -> 'data') <> 24 THEN
        RAISE EXCEPTION 'G9 case 2: series lengths not 24';
    END IF;
    IF (ds0 -> 'data' -> 23) <> 'null'::jsonb OR (ds1 -> 'data' -> 23) <> '10.00'::jsonb THEN
        RAISE EXCEPTION 'G9 case 2: Apr 2025 gap mismatch: loc=%, reg=%',
            ds0 -> 'data' -> 23, ds1 -> 'data' -> 23;
    END IF;

    -- Case 3: nonexistent rpid -> empty aligned arrays, no error
    q := replace(tpl, '%{id}', '999');
    EXECUTE q INTO STRICT rec;
    IF rec.labels IS DISTINCT FROM ARRAY[]::text[]
       OR jsonb_array_length((rec.datasets[1])::jsonb -> 'data') <> 0 THEN
        RAISE EXCEPTION 'G9 case 3: nonexistent rpid should return empty arrays, got %', rec;
    END IF;

    -- Case 4: json_array holding a JSON null -> empty location series, no error
    INSERT INTO geodata.uk_glx_geodata_retail_place_footfall_tracker_mapp
    VALUES (3, 'region_1', 'city_1', 'null'::jsonb);
    q := replace(tpl, '%{id}', '3');
    EXECUTE q INTO STRICT rec;
    IF ((rec.datasets[1])::jsonb -> 'data') IS DISTINCT FROM '[null, null, null]'::jsonb THEN
        RAISE EXCEPTION 'G9 case 4: JSON null series mismatch: %', rec.datasets[1];
    END IF;

    -- Case 5: other days of the month -> one label per month, latest value of the month
    INSERT INTO geodata.uk_glx_geodata_retail_place_footfall_tracker_mapp
    VALUES (4, 'region_1', 'city_1', '[
        {"month": "2025-01-31", "yoy": 0.1},
        {"month": "2025-03-31", "yoy": 0.3},
        {"month": "2025-03-15", "yoy": 0.9}
    ]'::jsonb);
    q := replace(tpl, '%{id}', '4');
    EXECUTE q INTO STRICT rec;
    IF rec.labels IS DISTINCT FROM ARRAY['Jan 2025', 'Feb 2025', 'Mar 2025']
       OR ((rec.datasets[1])::jsonb -> 'data') IS DISTINCT FROM '[10.0, null, 30.0]'::jsonb THEN
        RAISE EXCEPTION 'G9 case 5: month alignment mismatch: %', rec;
    END IF;
END $$;

-- =========================================================================
-- G10: output_area/queries/catchment_stats_demographics.sql (zero divisors)
-- =========================================================================

CREATE TEMP TABLE catchment_polys (
    id int PRIMARY KEY,
    geom_3857 geometry(Polygon, 3857)
);

INSERT INTO catchment_polys VALUES
    (1, ST_MakeEnvelope(0, 0, 10, 10, 3857)),     -- matches OA 1 (nonzero)
    (2, ST_MakeEnvelope(20, 20, 30, 30, 3857)),   -- matches OA 2 (all-zero denominators)
    (3, ST_MakeEnvelope(50, 50, 60, 60, 3857));   -- empty catchment (no OAs)

CREATE TABLE geodata.uk_glx_geodata_oa_metrics_new (
    population_current_desc text
);
INSERT INTO geodata.uk_glx_geodata_oa_metrics_new VALUES ('2024');

CREATE TABLE geodata.uk_glx_geodata_workers_postcode (
    workers numeric,
    geom_p_3857 geometry(Point, 3857)
);
INSERT INTO geodata.uk_glx_geodata_workers_postcode VALUES
    (100, ST_SetSRID(ST_Point(5, 5), 3857));

CREATE TABLE geodata.uk_glx_geodata_oa_metrics_2021 (
    geom_p_3857 geometry(Point, 3857),
    population_current numeric,
    population_projection jsonb,
    hhd_current numeric,
    white numeric,
    carownership_perc numeric,
    students numeric,
    housetype_houses numeric,
    housetype_flats numeric,
    housetype_other numeric,
    dwelling_ownhome numeric,
    dwelling_socialrented numeric,
    dwelling_privaterented numeric,
    abhrp numeric,
    c1hrp numeric,
    c2hrp numeric,
    dehrp numeric,
    oac_supergroup int,
    age0to17 numeric,
    age18to19 numeric,
    age20to24 numeric,
    age25to29 numeric,
    age30to44 numeric,
    age45to59 numeric,
    age60to74 numeric,
    age75plus numeric
);

INSERT INTO geodata.uk_glx_geodata_oa_metrics_2021 VALUES
    -- Nonzero OA inside polygon 1
    (ST_SetSRID(ST_Point(5, 5), 3857), 100,
     '{"pop_2023":101,"pop_2024":102,"pop_2025":103,"pop_2026":104,"pop_2027":105}'::jsonb,
     50, 80, 0.7, 10, 30, 15, 5, 25, 10, 15, 10, 15, 15, 10, 1,
     20, 5, 5, 10, 20, 20, 10, 10),
    -- All-zero OA inside polygon 2
    (ST_SetSRID(ST_Point(25, 25), 3857), 0,
     '{"pop_2023":0,"pop_2024":0,"pop_2025":0,"pop_2026":0,"pop_2027":0}'::jsonb,
     0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1,
     0, 0, 0, 0, 0, 0, 0, 0);

CREATE TABLE geodata.uk_glx_geodata_demog_national_totals_new (
    population_current numeric,
    ethnicity_white numeric,
    car_ownership numeric,
    students numeric,
    houses numeric,
    flats numeric,
    housetype_other numeric,
    ownhome numeric,
    social_rented numeric,
    private_rented numeric,
    social_grade_ab_uk numeric,
    social_grade_c1_uk numeric,
    social_grade_c2_uk numeric,
    social_grade_de_uk numeric,
    oac_supergroup_1_perc numeric,
    oac_supergroup_2_perc numeric,
    oac_supergroup_3_perc numeric,
    oac_supergroup_4_perc numeric,
    oac_supergroup_5_perc numeric,
    oac_supergroup_6_perc numeric,
    oac_supergroup_7_perc numeric,
    oac_supergroup_8_perc numeric,
    age_under_18_uk numeric,
    age_18to24_uk numeric,
    age_25to29_uk numeric,
    age_30to44_uk numeric,
    age_45to59_uk numeric,
    age_60plus_uk numeric
);

INSERT INTO geodata.uk_glx_geodata_demog_national_totals_new VALUES
    (1000, 800, 700, 100, 600, 300, 100, 500, 200, 300,
     200, 300, 250, 250,
     0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.2, 0.2,
     200, 100, 100, 200, 200, 200);

DO $$
DECLARE
    tpl        text;
    q          text;
    before_v text;
    after_v text;
    row_cnt    int;
    non_null_i int;
BEGIN
    SELECT body INTO tpl FROM _templates WHERE name = 'catchment';

    -- 1. Nonzero catchment + nonzero national
    q := replace(replace(replace(tpl, '${table}', 'catchment_polys'), '${id_field}', 'id'), '%{id}', '1');
    EXECUTE format('SELECT count(*), count(index) FROM (%s) t', q) INTO row_cnt, non_null_i;
    IF row_cnt <> 33 OR non_null_i <> 25 THEN
        RAISE EXCEPTION 'G10 nonzero baseline: expected 33 rows / 25 indexes, got % / %', row_cnt, non_null_i;
    END IF;

    -- 2. Zero local population, households, housing, ownership, social buckets
    q := replace(replace(replace(tpl, '${table}', 'catchment_polys'), '${id_field}', 'id'), '%{id}', '2');
    EXECUTE format('SELECT count(*) FROM (%s) t', q) INTO row_cnt;
    IF row_cnt <> 33 THEN
        RAISE EXCEPTION 'G10 zero-local catchment: expected 33 rows, got %', row_cnt;
    END IF;

    -- 3. Empty catchment (no intersecting OAs)
    q := replace(replace(replace(tpl, '${table}', 'catchment_polys'), '${id_field}', 'id'), '%{id}', '3');
    EXECUTE format('SELECT count(*) FROM (%s) t', q) INTO row_cnt;
    IF row_cnt <> 33 THEN
        RAISE EXCEPTION 'G10 empty catchment: expected 33 rows, got %', row_cnt;
    END IF;

    -- One unknown component leaves the UK rate and index of its group unknown
    BEGIN
        UPDATE geodata.uk_glx_geodata_demog_national_totals_new
        SET housetype_other = null, private_rented = null, social_grade_ab_uk = null, age_30to44_uk = null;
        q := replace(replace(replace(tpl, '${table}', 'catchment_polys'), '${id_field}', 'id'), '%{id}', '1');
        EXECUTE format('SELECT count(*) FROM (%s) t WHERE (uk IS NOT NULL OR index IS NOT NULL) AND measure IN (%L, %L, %L, %L, %L, %L, %L, %L, %L, %L)', q,
            'House %', 'Flats %', 'Own Home %', 'Social Rented %', 'Private Rented %',
            'Social Grade AB %', 'Social Grade C1 %', 'Social Grade C2 %', 'Social Grade DE %', 'Age 25 - 44 %') INTO row_cnt;
        IF row_cnt <> 0 THEN
            RAISE EXCEPTION 'G10 partly unknown national totals: % rates or indexes shown', row_cnt;
        END IF;
        RAISE EXCEPTION 'undo' USING ERRCODE = 'P9999';
    EXCEPTION WHEN SQLSTATE 'P9999' THEN NULL;
    END;

    -- An area with an unknown component does not change the local shares
    BEGIN
        q := replace(replace(replace(tpl, '${table}', 'catchment_polys'), '${id_field}', 'id'), '%{id}', '1');
        q := format('SELECT string_agg(measure || catchment, %L ORDER BY measure) FROM (%s) t WHERE measure IN (%L, %L, %L, %L)', ',', q,
            'House %', 'Own Home %', 'Social Grade C1 %', 'Age 25 - 44 %');
        EXECUTE q INTO before_v;
        INSERT INTO geodata.uk_glx_geodata_oa_metrics_2021
        SELECT (jsonb_populate_record(m, '{"housetype_other": null, "dwelling_privaterented": null, "abhrp": null, "age30to44": null}')).*
        FROM geodata.uk_glx_geodata_oa_metrics_2021 m WHERE st_x(geom_p_3857) < 10;
        UPDATE geodata.uk_glx_geodata_oa_metrics_2021
        SET housetype_houses = housetype_houses * 7, dwelling_ownhome = dwelling_ownhome * 7, c1hrp = c1hrp * 7, age25to29 = age25to29 * 7
        WHERE abhrp IS NULL;
        EXECUTE q INTO after_v;
        IF before_v IS NULL OR before_v IS DISTINCT FROM after_v THEN
            RAISE EXCEPTION 'G10 incomplete area changed the shares: % / %', before_v, after_v;
        END IF;
        -- An area without a population must not add to the age shares
        q := replace(replace(replace(tpl, '${table}', 'catchment_polys'), '${id_field}', 'id'), '%{id}', '1');
        q := format('SELECT string_agg(measure || catchment, %L ORDER BY measure) FROM (%s) t WHERE measure IN (%L, %L, %L)', ',', q,
            'Age 18 -24 %', 'Age 25 - 44 %', 'Age 60+ %');
        DELETE FROM geodata.uk_glx_geodata_oa_metrics_2021 WHERE abhrp IS NULL;
        EXECUTE q INTO before_v;
        INSERT INTO geodata.uk_glx_geodata_oa_metrics_2021
        SELECT (jsonb_populate_record(m, '{"population_current": null}')).*
        FROM geodata.uk_glx_geodata_oa_metrics_2021 m WHERE st_x(geom_p_3857) < 10;
        EXECUTE q INTO after_v;
        IF before_v NOT LIKE '%18%25%60%' OR before_v IS DISTINCT FROM after_v THEN
            RAISE EXCEPTION 'G10 area without population changed the age shares: % / %', before_v, after_v;
        END IF;
        RAISE EXCEPTION 'undo' USING ERRCODE = 'P9999';
    EXCEPTION WHEN SQLSTATE 'P9999' THEN NULL;
    END;

    -- Unknown national age bands must not show as zero
    UPDATE geodata.uk_glx_geodata_demog_national_totals_new SET age_25to29_uk = null, age_30to44_uk = null;
    q := replace(replace(replace(tpl, '${table}', 'catchment_polys'), '${id_field}', 'id'), '%{id}', '1');
    EXECUTE format('SELECT count(*) FROM (%s) t WHERE measure = %L AND uk IS NULL', q, 'Age 25 - 44 %') INTO row_cnt;
    IF row_cnt <> 1 THEN
        RAISE EXCEPTION 'G10 unknown national age band: expected a null UK rate';
    END IF;

    -- 4. Zero national denominators (and zero national_numbers index baseline)
    UPDATE geodata.uk_glx_geodata_demog_national_totals_new
    SET population_current = 0,
        houses = 0, flats = 0, housetype_other = 0,
        ownhome = 0, social_rented = 0, private_rented = 0,
        social_grade_ab_uk = 0, social_grade_c1_uk = 0, social_grade_c2_uk = 0, social_grade_de_uk = 0,
        oac_supergroup_1_perc = 0;

    q := replace(replace(replace(tpl, '${table}', 'catchment_polys'), '${id_field}', 'id'), '%{id}', '1');
    EXECUTE format('SELECT count(*), count(index) FROM (%s) t', q) INTO row_cnt, non_null_i;
    IF row_cnt <> 33 OR non_null_i <> 7 THEN
        RAISE EXCEPTION 'G10 zero-national denominators: expected 33 rows / 7 nonzero OAC indexes, got % / %',
            row_cnt, non_null_i;
    END IF;
END $$;

SELECT 'geotam.sql: ALL G1, G6, G7, G8, G9, AND G10 CHECKS PASSED' AS result;

ROLLBACK;
