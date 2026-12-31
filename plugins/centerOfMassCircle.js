console.log('centerOfMassCircle')

import * as turf from 'https://esm.sh/@turf/turf@7.1.0';

mapp.layer.featureFormats.centerOfMassCircle = centerOfMassCircle

function centerOfMassCircle(layer, features) {

  const formatGeojson = new ol.format.GeoJSON()

  mapp.layer.featureFields.reset(layer);

  const layerSrid = String(layer.srid || '4326');
  const mapSrid = String(layer.mapview?.srid || '3857');

  return features.map((feature) => {

    // Populate featureFields values array with feature property values.
    layer.params.fields?.forEach(field => {

      layer.featureFields[field].values.push(feature.properties[field]);
    })

    let geojsonGeometry = feature.geometry;

    // Turf requires WGS84 (EPSG:4326) geographic coordinates.
    if (layerSrid !== '4326') {
      const olGeom = formatGeojson.readGeometry(feature.geometry, {
        dataProjection: `EPSG:${layerSrid}`,
        featureProjection: 'EPSG:4326',
      });
      geojsonGeometry = formatGeojson.writeGeometryObject(olGeom);
    }

    const center = turf.centerOfMass(geojsonGeometry)

    const area = turf.area(geojsonGeometry)

    const radius =  Math.sqrt(area/Math.PI) / 1000

    const circle = turf.circle(center, radius)

    return new ol.Feature({
      id: feature.id,
      geometry: formatGeojson.readGeometry(circle.geometry, {
        dataProjection: 'EPSG:4326',
        featureProjection: `EPSG:${mapSrid}`,
      }),
      ...feature.properties
    })

  })
}
