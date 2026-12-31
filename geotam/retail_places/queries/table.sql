SELECT
id, 
rp_name, 
rp_type, 
comp_strgh, 
est_brands 
FROM geodata.uk_glx_geodata_retail_place_updated 
WHERE true ${viewport} ${filter}
ORDER BY comp_strgh DESC NULLS LAST, rp_name ASC NULLS LAST, id ASC
LIMIT 99;