import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[char]));
}

export function TutorMap({ cities, tutors, selectedCityId, onSelectCity }) {
  const nodeRef = useRef(null);
  const mapRef = useRef(null);
  const onSelectRef = useRef(onSelectCity);
  onSelectRef.current = onSelectCity;

  useEffect(() => {
    if (!nodeRef.current || mapRef.current) return undefined;
    const map = L.map(nodeRef.current, { scrollWheelZoom: true }).setView([53.7, 28.0], 6);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 18,
    }).addTo(map);
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return undefined;
    const layer = L.layerGroup().addTo(map);
    const byCity = new Map();
    tutors.forEach((tutor) => {
      const id = tutor.city?.id;
      if (!id) return;
      const list = byCity.get(id) || [];
      list.push(tutor);
      byCity.set(id, list);
    });
    cities.forEach((city) => {
      if (city.latitude == null || city.longitude == null) return;
      const people = byCity.get(city.id) || [];
      const selected = String(selectedCityId || '') === String(city.id);
      const marker = L.circleMarker([city.latitude, city.longitude], {
        radius: selected ? 12 : people.length ? 9 : 7,
        color: '#0f6e6e',
        fillColor: selected || people.length ? '#0f6e6e' : '#d9efe9',
        fillOpacity: 0.95,
        weight: 2,
      });
      const names = people.length
        ? people.map((tutor) => escapeHtml(tutor.full_name)).join(', ')
        : 'На этой странице каталога пока никого нет';
      marker.bindPopup(`<strong>${escapeHtml(city.name)}</strong><br>${names}`);
      marker.on('click', () => onSelectRef.current?.(city.id));
      marker.addTo(layer);
    });
    map.invalidateSize();
    return () => {
      map.removeLayer(layer);
    };
  }, [cities, tutors, selectedCityId]);

  return <div ref={nodeRef} className="tutor-map" role="region" aria-label="Карта репетиторов по городам Беларуси" />;
}
