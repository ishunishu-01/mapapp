import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import L from 'leaflet';
import { api, getVisitorToken, setVisitorToken, visitorApi, VEHICLES, bezierArc, calcBearing, fmtDist, fmtTime } from '../lib/api';

function escHtml(s) {
    return String(s || '').replace(/[&<>"']/g, (c) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
    }[c]));
}

function haversineMeters(lat1, lng1, lat2, lng2) {
    const R = 6371000;
    const toRad = (d) => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function getStepIcon(step) {
    const t = step.maneuver?.type || '';
    const m = step.maneuver?.modifier || '';
    const map = {
        depart: 'fa-solid fa-play-circle',
        arrive: 'fa-solid fa-flag-checkered',
        'turn-left': 'fa-solid fa-turn-left',
        'turn-right': 'fa-solid fa-turn-right',
        'turn-sharp left': 'fa-solid fa-turn-left',
        'turn-sharp right': 'fa-solid fa-turn-right',
        'turn-slight left': 'fa-solid fa-turn-left',
        'turn-slight right': 'fa-solid fa-turn-right',
        'turn-straight': 'fa-solid fa-arrow-up',
        merge: 'fa-solid fa-code-merge',
        roundabout: 'fa-solid fa-rotate-right',
        rotary: 'fa-solid fa-rotate-right',
        'fork-left': 'fa-solid fa-turn-left',
        'fork-right': 'fa-solid fa-turn-right',
    };
    const key = m ? `${t}-${m}` : t;
    return map[key] || map[t] || 'fa-solid fa-arrow-up';
}

function getStepText(step) {
    const t = step.maneuver?.type || '';
    const m = step.maneuver?.modifier || '';
    const road = step.name ? ` onto ${step.name}` : '';
    if (t === 'depart') return `Start${road}`;
    if (t === 'arrive') return 'Arrive at destination';
    if (t === 'turn') return `Turn ${m}${road}`.trim();
    if (t === 'merge') return `Merge${road}`;
    if (t === 'roundabout' || t === 'rotary') return `Enter roundabout${road}`;
    if (t === 'fork') return `Keep ${m}${road}`;
    if (t === 'off ramp') return `Take exit ${m}${road}`;
    return m ? `${t} ${m}${road}` : `Continue${road}`;
}

export default function PublicMap() {
    const mapElRef = useRef(null);
    const mapRef = useRef(null);
    const mrkARef = useRef(null);
    const mrkBRef = useRef(null);
    const userMrkRef = useRef(null);
    const accCircleRef = useRef(null);
    const routeLineRef = useRef(null);
    const simMrkRef = useRef(null);
    const hotelMarkersRef = useRef([]);
    const adminSpotMarkersRef = useRef([]);
    const spotMarkersRef = useRef([]);
    const radiusCircleRef = useRef(null);
    const selectedHotelRef = useRef(null);

    const ptARef = useRef(null);
    const ptBRef = useRef(null);
    const modeRef = useRef('gps');
    const vehicleRef = useRef('car');
    const userPosRef = useRef(null);
    const firstFixRef = useRef(true);
    const routeCoordsRef = useRef([]);
    const roadDistRef = useRef(0);
    const directDistRef = useRef(0);
    const photoReqIdRef = useRef(0);

    // Simulation refs
    const simRunningRef = useRef(false);
    const simProgRef = useRef(0);
    const simSpdRef = useRef(1);
    const simRafRef = useRef(null);
    const simLastRef = useRef(null);
    const stepCumDistRef = useRef([]);

    // UI State
    const [vehicle, setVehicle] = useState('car');
    const [mode, setMode] = useState('gps');
    const [trayOpen, setTrayOpen] = useState(false);
    const [hotelsOpen, setHotelsOpen] = useState(false);
    const [searchQ, setSearchQ] = useState('');
    const [searchItems, setSearchItems] = useState([]);
    const [searchHotelMatches, setSearchHotelMatches] = useState([]);
    const [areaPlace, setAreaPlace] = useState(null); // { name, lat, lng }
    const [hotelFilter, setHotelFilter] = useState('');
    const [lightboxPost, setLightboxPost] = useState(null);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const suppressSearchRef = useRef(false);
    const [status, setStatus] = useState({ msg: 'Waiting for GPS...', kind: '' });
    const [tip, setTip] = useState('');

    // Hotels & Nearby Spots
    const [hotels, setHotels] = useState([]);
    const [customSpots, setCustomSpots] = useState([]);
    const [drawerTab, setDrawerTab] = useState('hotels'); // 'hotels' | 'spots'
    const [selectedHotel, setSelectedHotel] = useState(null);
    const [radiusKm, setRadiusKm] = useState(10);
    const [nearbySpots, setNearbySpots] = useState([]);
    const [nearbyLoading, setNearbyLoading] = useState(false);
    const [visitorUser, setVisitorUser] = useState(null);

    useEffect(() => {
        if (!getVisitorToken()) return;
        visitorApi.get('/auth/me')
            .then(({ data }) => {
                if (data.authenticated && data.user?.role === 'user') {
                    setVisitorUser(data.user);
                } else {
                    setVisitorToken(null);
                }
            })
            .catch(() => setVisitorToken(null));
    }, []);

    async function handleVisitorLogout() {
        await visitorApi.post('/logout').catch(() => {});
        setVisitorToken(null);
        setVisitorUser(null);
    }

    // Route & Card State
    const [cardVisible, setCardVisible] = useState(false);
    const [cardMin, setCardMin] = useState(true);
    const cardVisibleRef = useRef(false);
    const cardMinRef = useRef(true);
    const [metrics, setMetrics] = useState({ dist: '--', time: '--', eta: '--', spd: '--', distLabel: 'Distance' });
    const [placeHero, setPlaceHero] = useState(null); // { title, photo, desc }
    const [routeSteps, setRouteSteps] = useState([]);
    const [dirOpen, setDirOpen] = useState(false);
    const [activeStepIdx, setActiveStepIdx] = useState(0);

    // Sim UI state
    const [simState, setSimState] = useState('idle'); // idle | running | paused | done
    const [simSpd, setSimSpd] = useState(1);
    const [simPct, setSimPct] = useState(0);
    const [simLeft, setSimLeft] = useState('--');

    useEffect(() => {
        modeRef.current = mode;
    }, [mode]);

    useEffect(() => {
        vehicleRef.current = vehicle;
    }, [vehicle]);

    useEffect(() => {
        selectedHotelRef.current = selectedHotel;
    }, [selectedHotel]);

    useEffect(() => {
        cardVisibleRef.current = cardVisible;
    }, [cardVisible]);

    useEffect(() => {
        cardMinRef.current = cardMin;
    }, [cardMin]);

    // Initialize Leaflet Map + GPS + Load Public Hotels
    useEffect(() => {
        if (!mapElRef.current || mapRef.current) return;

        const map = L.map(mapElRef.current, { zoomControl: true }).setView([7.2906, 80.6337], 8);
        const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; OpenStreetMap contributors',
            maxZoom: 19,
        }).addTo(map);
        const street = L.tileLayer(
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
            { attribution: '&copy; Esri', maxZoom: 19 }
        );
        const satellite = L.tileLayer(
            'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
            { attribution: '&copy; Esri', maxZoom: 19 }
        );
        const topo = L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; OpenTopoMap',
            maxZoom: 17,
        });

        L.control.layers(
            { '🗺️ OpenStreetMap': osm, '🏙️ Esri Street': street, '🛰️ Satellite': satellite, '⛰️ Topo': topo },
            {},
            { position: 'bottomright' }
        ).addTo(map);

        map.on('click', (e) => {
            setTrayOpen(false);
            const ll = [e.latlng.lat, e.latlng.lng];
            if (modeRef.current === 'gps') {
                if (!userPosRef.current) {
                    alert('GPS not ready yet. Please allow location or pick a Hotel / use Pick 2 Places mode.');
                    return;
                }
                const start = [userPosRef.current.lat, userPosRef.current.lng];
                ptARef.current = start;
                ptBRef.current = ll;
                placeMarkerA(start, 'My Location');
                placeMarkerB(ll, 'Destination');
                calcRoute();
                fetchPlacePhoto(ll[0], ll[1], '', mrkBRef.current);
            } else {
                if (!ptARef.current) {
                    ptARef.current = ll;
                    placeMarkerA(ll, 'Point A');
                    fetchPlacePhoto(ll[0], ll[1], '', mrkARef.current);
                    setTip('Now search or click on map for Point B');
                } else if (!ptBRef.current) {
                    ptBRef.current = ll;
                    placeMarkerB(ll, 'Point B');
                    calcRoute();
                    fetchPlacePhoto(ll[0], ll[1], '', mrkBRef.current);
                    setTip('');
                } else {
                    clearPoints();
                    ptARef.current = ll;
                    placeMarkerA(ll, 'Point A');
                    fetchPlacePhoto(ll[0], ll[1], '', mrkARef.current);
                    setTip('Now search or click on map for Point B');
                }
            }
        });

        const minimizeCardOnMapInteract = () => {
            if (cardVisibleRef.current && !cardMinRef.current) {
                setCardMin(true);
            }
        };

        const mapContainer = map.getContainer();
        const handleWheel = () => minimizeCardOnMapInteract();
        const handleTouchMove = (e) => {
            if (e.touches && e.touches.length >= 2) {
                minimizeCardOnMapInteract();
            }
        };
        const handleContainerClick = (e) => {
            if (e.target && typeof e.target.closest === 'function' && e.target.closest('.leaflet-control-zoom')) {
                minimizeCardOnMapInteract();
            }
        };

        map.on('dragstart', minimizeCardOnMapInteract);
        map.on('popupopen', minimizeCardOnMapInteract);
        mapContainer.addEventListener('wheel', handleWheel, { passive: true });
        mapContainer.addEventListener('touchmove', handleTouchMove, { passive: true });
        mapContainer.addEventListener('click', handleContainerClick);

        mapRef.current = map;
        startGPS();
        loadHotels();

        return () => {
            if (simRafRef.current) cancelAnimationFrame(simRafRef.current);
            map.off('dragstart', minimizeCardOnMapInteract);
            map.off('popupopen', minimizeCardOnMapInteract);
            mapContainer.removeEventListener('wheel', handleWheel);
            mapContainer.removeEventListener('touchmove', handleTouchMove);
            mapContainer.removeEventListener('click', handleContainerClick);
            map.remove();
            mapRef.current = null;
        };
    }, []);

    async function loadHotels() {
        try {
            const { data } = await api.get('/hotels');
            setHotels(data.hotels || []);
            setCustomSpots(data.spots || []);
        } catch {
            // Leave empty if unreachable
        }
    }

    // Plot Hotel pins whenever hotels or selectedHotel updates
    useEffect(() => {
        const map = mapRef.current;
        if (!map) return;

        hotelMarkersRef.current.forEach((m) => map.removeLayer(m));
        hotelMarkersRef.current = [];

        hotels.forEach((h) => {
            const isSel = selectedHotel && String(selectedHotel.id) === String(h.id);
            const icon = L.divIcon({
                html: `<div class="hPin ${isSel ? 'active' : ''}"><i class="fa-solid fa-hotel"></i></div>`,
                className: '',
                iconSize: isSel ? [42, 42] : [36, 36],
                iconAnchor: isSel ? [21, 21] : [18, 18],
            });
            const m = L.marker([h.lat, h.lng], { icon }).addTo(map);
            const price = h.price_lkr > 0 ? `LKR ${Number(h.price_lkr).toLocaleString()}/night` : h.category;
            const pkgCount = Array.isArray(h.packages) ? h.packages.length : 0;
            const postCount = Array.isArray(h.posts) ? h.posts.length : 0;
            const amList = Array.isArray(h.amenities) ? h.amenities.slice(0, 3).join(' · ') : '';
            m.bindPopup(`
                <div style="max-width:225px;font-family:sans-serif">
                    <b style="font-size:13px;color:#0f172a">🏨 ${escHtml(h.name)}</b><br/>
                    <span style="font-size:11px;color:#b45309;font-weight:700">${escHtml(h.city || h.category)} · ${escHtml(price)}</span><br/>
                    ${pkgCount > 0 ? `<div style="margin-top:3px;font-size:11px;color:#047857;font-weight:700">🎁 ${pkgCount} Package${pkgCount > 1 ? 's' : ''} Available</div>` : ''}
                    ${postCount > 0 ? `<div style="margin-top:2px;font-size:11px;color:#2563eb;font-weight:700">📸 ${postCount} Photo Post${postCount > 1 ? 's' : ''}</div>` : ''}
                    ${amList ? `<div style="margin-top:2px;font-size:10px;color:#475569">${escHtml(amList)}</div>` : ''}
                    <button id="pop-hotel-${h.id}" style="margin-top:6px;width:100%;padding:6px;border:none;border-radius:8px;background:#2563eb;color:#fff;font-weight:700;font-size:11px;cursor:pointer">
                        Photos, Packages & Nearby
                    </button>
                    <button id="pop-hotel-ab-${h.id}" style="margin-top:4px;width:100%;padding:5px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;color:#334155;font-weight:700;font-size:11px;cursor:pointer">
                        Pick as Point A / B
                    </button>
                </div>
            `);
            m.on('popupopen', () => {
                const btn = document.getElementById(`pop-hotel-${h.id}`);
                if (btn) {
                    btn.onclick = () => {
                        setHotelsOpen(true);
                        exploreAroundHotel(h, radiusKm);
                    };
                }
                const abBtn = document.getElementById(`pop-hotel-ab-${h.id}`);
                if (abBtn) {
                    abBtn.onclick = () => {
                        m.closePopup();
                        pickPointInTwoMode([h.lat, h.lng], `🏨 ${h.name}`, h.photo_url || '', h.description || '');
                    };
                }
            });
            hotelMarkersRef.current.push(m);
        });
    }, [hotels, selectedHotel, radiusKm]);

    // Always plot Admin-entered Tourist Spots on the public map (like Hotels)
    useEffect(() => {
        const map = mapRef.current;
        if (!map) return;

        adminSpotMarkersRef.current.forEach((m) => map.removeLayer(m));
        adminSpotMarkersRef.current = [];

        customSpots.forEach((s) => {
            const icon = L.divIcon({
                html: '<div class="tPin" title="Tourist Attraction"><i class="fa-solid fa-landmark"></i></div>',
                className: '',
                iconSize: [32, 32],
                iconAnchor: [16, 16],
            });
            const m = L.marker([s.lat, s.lng], { icon }).addTo(map);
            const descSnippet = s.description ? `${s.description.slice(0, 90)}${s.description.length > 90 ? '...' : ''}` : '';
            m.bindPopup(`
                <div style="text-align:center;max-width:220px;font-family:sans-serif">
                    ${s.photo_url ? `<img src="${escHtml(s.photo_url)}" onerror="this.style.display='none'" style="width:100%;height:110px;object-fit:cover;border-radius:8px;margin-bottom:6px;display:block"/>` : ''}
                    <b style="font-size:13px;color:#0f172a">📍 ${escHtml(s.name)}</b><br/>
                    <span style="display:inline-block;margin:2px 0;padding:1px 7px;border-radius:6px;background:#ede9fe;color:#6d28d9;font-size:10px;font-weight:700">${escHtml(s.category || 'Attraction')}</span>
                    ${descSnippet ? `<p style="font-size:11px;color:#475569;margin:4px 0 6px 0;line-height:1.35">${escHtml(descSnippet)}</p>` : ''}
                    <button id="pop-admin-spot-${s.id}" style="margin-top:4px;width:100%;padding:6px;border:none;border-radius:8px;background:#7c3aed;color:#fff;font-weight:700;font-size:11px;cursor:pointer">
                        Get Directions Here
                    </button>
                    <button id="pop-admin-ab-${s.id}" style="margin-top:4px;width:100%;padding:5px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;color:#334155;font-weight:700;font-size:11px;cursor:pointer">
                        Pick as Point A / B
                    </button>
                </div>
            `, { maxWidth: 250 });

            m.on('popupopen', () => {
                const btn = document.getElementById(`pop-admin-spot-${s.id}`);
                if (btn) btn.onclick = () => routeToAdminSpot(s);
                const abBtn = document.getElementById(`pop-admin-ab-${s.id}`);
                if (abBtn) {
                    abBtn.onclick = () => {
                        m.closePopup();
                        pickPointInTwoMode([s.lat, s.lng], s.name, s.photo_url || '', s.description || '');
                    };
                }
            });

            adminSpotMarkersRef.current.push(m);
        });
    }, [customSpots]);

    // Search debounce (Places + Area-Related Hotels)
    useEffect(() => {
        if (suppressSearchRef.current) {
            suppressSearchRef.current = false;
            return;
        }
        const q = searchQ.trim();
        if (q.length < 2) {
            setSearchItems([]);
            setSearchHotelMatches([]);
            return;
        }
        const timer = setTimeout(async () => {
            const ql = q.toLowerCase();
            const buildHotelMatches = (refLat, refLng, refLabel) => {
                const scored = hotels
                    .map((h) => {
                        const textHit =
                            (h.name || '').toLowerCase().includes(ql) ||
                            (h.city || '').toLowerCase().includes(ql) ||
                            (h.category || '').toLowerCase().includes(ql);
                        const dist =
                            typeof refLat === 'number' && typeof refLng === 'number'
                                ? haversineMeters(refLat, refLng, h.lat, h.lng)
                                : null;
                        const nearHit = dist !== null && dist <= 25000;
                        if (!textHit && !nearHit) return null;
                        return {
                            ...h,
                            _textHit: textHit,
                            _dist: dist,
                            _refLabel: refLabel || h.city || '',
                        };
                    })
                    .filter(Boolean);

                scored.sort((a, b) => {
                    if (a._textHit !== b._textHit) return a._textHit ? -1 : 1;
                    if (a._dist !== null && b._dist !== null) return a._dist - b._dist;
                    return 0;
                });
                return scored.slice(0, 6);
            };

            const coordMatch = q.match(/^([-\d.]+)\s*,\s*([-\d.]+)$/);
            if (coordMatch) {
                const clat = +coordMatch[1];
                const clng = +coordMatch[2];
                const label = `${parseFloat(coordMatch[1]).toFixed(4)}, ${parseFloat(coordMatch[2]).toFixed(4)}`;
                setSearchItems([
                    {
                        id: 'coord',
                        name: label,
                        sub: 'Custom Coordinates',
                        lat: clat,
                        lng: clng,
                    },
                ]);
                setSearchHotelMatches(buildHotelMatches(clat, clng, label));
                return;
            }
            try {
                const res = await fetch(
                    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=en&format=json`
                );
                const d = await res.json();
                const places = (d.results || []).map((r) => ({
                    id: r.id,
                    name: r.name,
                    sub: [r.admin1, r.country].filter(Boolean).join(', '),
                    lat: r.latitude,
                    lng: r.longitude,
                }));
                setSearchItems(places);
                const first = places[0];
                setSearchHotelMatches(buildHotelMatches(first?.lat, first?.lng, first?.name));
            } catch {
                setSearchItems([]);
                setSearchHotelMatches(buildHotelMatches(null, null, ''));
            }
        }, 250);
        return () => clearTimeout(timer);
    }, [searchQ, hotels]);

    function placeMarkerA(ll, title) {
        const map = mapRef.current;
        if (!map) return;
        if (mrkARef.current) map.removeLayer(mrkARef.current);
        const m = L.marker(ll, {
            draggable: true,
            icon: L.divIcon({
                html: '<div class="pin pinA">A</div>',
                className: '',
                iconSize: [32, 32],
                iconAnchor: [16, 16],
                popupAnchor: [0, -18],
            }),
        })
            .addTo(map)
            .bindPopup(`<b>${escHtml(title)}</b><br/>${ll[0].toFixed(4)}, ${ll[1].toFixed(4)}`);

        m.on('dragend', (ev) => {
            const pos = ev.target.getLatLng();
            ptARef.current = [pos.lat, pos.lng];
            if (ptBRef.current) calcRoute();
        });
        mrkARef.current = m;
    }

    function placeMarkerB(ll, title) {
        const map = mapRef.current;
        if (!map) return;
        if (mrkBRef.current) map.removeLayer(mrkBRef.current);
        const m = L.marker(ll, {
            draggable: true,
            icon: L.divIcon({
                html: '<div class="pin pinB">B</div>',
                className: '',
                iconSize: [32, 32],
                iconAnchor: [16, 16],
                popupAnchor: [0, -18],
            }),
        })
            .addTo(map)
            .bindPopup(`<b>${escHtml(title)}</b><br/>${ll[0].toFixed(4)}, ${ll[1].toFixed(4)}`);

        m.on('dragend', (ev) => {
            const pos = ev.target.getLatLng();
            ptBRef.current = [pos.lat, pos.lng];
            fetchPlacePhoto(pos.lat, pos.lng, title, mrkBRef.current);
            if (ptARef.current) calcRoute();
        });
        mrkBRef.current = m;
    }

    function onPickSearchHotel(hotel) {
        setSearchItems([]);
        setSearchHotelMatches([]);
        suppressSearchRef.current = true;
        setSearchQ(hotel.name);
        setDrawerTab('hotels');
        setHotelsOpen(true);
        setTrayOpen(false);
        exploreAroundHotel(hotel, radiusKm);
    }

    function onPickSearch(item) {
        setSearchItems([]);
        setSearchHotelMatches([]);
        suppressSearchRef.current = true;
        setSearchQ(item.name);
        setAreaPlace({ name: item.name, lat: item.lat, lng: item.lng });
        const ll = [item.lat, item.lng];

        if (modeRef.current === 'gps') {
            const start = userPosRef.current ? [userPosRef.current.lat, userPosRef.current.lng] : [6.927, 79.861];
            ptARef.current = start;
            ptBRef.current = ll;
            placeMarkerA(start, 'My Location');
            placeMarkerB(ll, item.name);
            calcRoute();
            fetchPlacePhoto(ll[0], ll[1], item.name, mrkBRef.current);
            setTip('');
        } else {
            if (!ptARef.current) {
                ptARef.current = ll;
                placeMarkerA(ll, item.name);
                mapRef.current?.setView(ll, 14);
                fetchPlacePhoto(ll[0], ll[1], item.name, mrkARef.current);
                setTip(`Point A: ${item.name}. Now search or click for Point B.`);
            } else {
                ptBRef.current = ll;
                placeMarkerB(ll, item.name);
                calcRoute();
                fetchPlacePhoto(ll[0], ll[1], item.name, mrkBRef.current);
                setTip('');
            }
        }
    }

    async function calcRoute(overrideVehicleKey) {
        const ptA = ptARef.current;
        const ptB = ptBRef.current;
        if (!ptA || !ptB) return;

        directDistRef.current = L.latLng(ptA).distanceTo(L.latLng(ptB));
        setTrayOpen(false);
        setCardVisible(true);
        setCardMin(true);

        try {
            const url = `https://router.project-osrm.org/route/v1/driving/${ptA[1]},${ptA[0]};${ptB[1]},${ptB[0]}?overview=full&geometries=geojson&steps=true`;
            const res = await fetch(url);
            const dat = await res.json();
            if (dat.code === 'Ok' && dat.routes?.length) {
                roadDistRef.current = dat.routes[0].distance;
                routeCoordsRef.current = dat.routes[0].geometry.coordinates.map((c) => [c[1], c[0]]);
                const steps = dat.routes[0].legs?.[0]?.steps || [];
                setRouteSteps(steps);
                let cum = 0;
                stepCumDistRef.current = steps.map((s) => {
                    const start = cum;
                    cum += s.distance || 0;
                    return start;
                });
            } else {
                roadDistRef.current = directDistRef.current * 1.25;
                routeCoordsRef.current = [ptA, ptB];
                setRouteSteps([]);
                stepCumDistRef.current = [];
            }
        } catch {
            roadDistRef.current = directDistRef.current * 1.25;
            routeCoordsRef.current = [ptA, ptB];
            setRouteSteps([]);
            stepCumDistRef.current = [];
        }

        updateMetrics(overrideVehicleKey || vehicleRef.current);
    }

    function updateMetrics(vKey = vehicleRef.current) {
        const ptA = ptARef.current;
        const ptB = ptBRef.current;
        if (!ptA || !ptB) return;

        const v = VEHICLES[vKey];
        let dist;
        let coords;
        let distLabel = 'Road Distance';

        if (v.type === 'flight') {
            dist = directDistRef.current;
            coords = bezierArc(ptA, ptB);
            distLabel = 'Flight Distance';
        } else if (v.type === 'rail') {
            dist = directDistRef.current * v.mult;
            coords = [ptA, ptB];
            distLabel = 'Rail Distance';
        } else {
            dist = roadDistRef.current || directDistRef.current * 1.25;
            coords = routeCoordsRef.current.length ? routeCoordsRef.current : [ptA, ptB];
        }

        routeCoordsRef.current = coords;
        const secs = dist / ((v.speed * 1000) / 3600) + v.delay * 60;
        const etaDate = new Date(Date.now() + secs * 1000);

        setMetrics({
            dist: fmtDist(dist),
            time: fmtTime(secs),
            eta: `ETA: ${etaDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
            spd: `Avg: ~${v.speed} km/h`,
            distLabel,
        });

        const map = mapRef.current;
        if (map) {
            if (routeLineRef.current) map.removeLayer(routeLineRef.current);
            routeLineRef.current = L.polyline(coords, {
                color: v.color,
                weight: v.w,
                opacity: 0.9,
                dashArray: v.dash,
                lineJoin: 'round',
            }).addTo(map);
            map.fitBounds(routeLineRef.current.getBounds(), { padding: [80, 80] });
        }

        stopSim();
    }

    // Wikipedia Photo + Description Preview
    async function fetchPlacePhoto(lat, lng, name, targetMarker) {
        const reqId = ++photoReqIdRef.current;
        const cleanName = name && !['Destination', 'Point A', 'Point B'].includes(name) ? name.split(',')[0].trim() : '';
        let found = false;

        if (cleanName.length >= 2) {
            try {
                const res = await fetch(
                    `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(cleanName)}&prop=pageimages|extracts&piprop=thumbnail&pithumbsize=600&exintro=1&explaintext=1&exchars=200&format=json&origin=*`
                );
                const data = await res.json();
                if (reqId !== photoReqIdRef.current) return;
                const pages = data?.query?.pages || {};
                for (const pid of Object.keys(pages)) {
                    const p = pages[pid];
                    if (p?.thumbnail?.source) {
                        applyPhoto(p.title || cleanName, p.thumbnail.source, p.extract, lat, lng, targetMarker);
                        found = true;
                        break;
                    }
                }
            } catch {}
        }

        if (!found) {
            try {
                const res = await fetch(
                    `https://en.wikipedia.org/w/api.php?action=query&generator=geosearch&ggscoord=${lat}|${lng}&ggsradius=10000&ggslimit=8&prop=pageimages|extracts&piprop=thumbnail&pithumbsize=600&exintro=1&explaintext=1&exchars=200&format=json&origin=*`
                );
                const data = await res.json();
                if (reqId !== photoReqIdRef.current) return;
                const pages = data?.query?.pages || {};
                for (const pid of Object.keys(pages)) {
                    const p = pages[pid];
                    if (p?.thumbnail?.source) {
                        applyPhoto(p.title, p.thumbnail.source, p.extract, lat, lng, targetMarker);
                        found = true;
                        break;
                    }
                }
            } catch {}
        }

        if (!found) {
            try {
                const rRes = await fetch(
                    `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=en`
                );
                const rData = await rRes.json();
                if (reqId !== photoReqIdRef.current) return;
                const loc = rData.locality || rData.city || rData.principalSubdivision;
                if (loc) {
                    const wRes = await fetch(
                        `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(loc)}&prop=pageimages|extracts&piprop=thumbnail&pithumbsize=600&exintro=1&explaintext=1&exchars=200&format=json&origin=*`
                    );
                    const wData = await wRes.json();
                    if (reqId !== photoReqIdRef.current) return;
                    const pages = wData?.query?.pages || {};
                    for (const pid of Object.keys(pages)) {
                        const p = pages[pid];
                        if (p?.thumbnail?.source) {
                            applyPhoto(p.title || loc, p.thumbnail.source, p.extract, lat, lng, targetMarker);
                            found = true;
                            break;
                        }
                    }
                    if (!found && targetMarker) {
                        targetMarker
                            .bindPopup(
                                `<div style="text-align:center;font-family:sans-serif"><b>${escHtml(loc)}</b><br/><span style="font-size:11px;color:#64748b">${lat.toFixed(4)}, ${lng.toFixed(4)}</span></div>`
                            )
                            .openPopup();
                    }
                }
            } catch {}
        }
    }

    function applyPhoto(title, photoUrl, description, lat, lng, targetMarker) {
        const cleanDesc = description ? description.replace(/\s+/g, ' ').trim() : '';
        setPlaceHero({ title, photo: photoUrl, desc: cleanDesc });

        if (targetMarker) {
            const snippet = cleanDesc ? `${cleanDesc.slice(0, 85)}...` : '';
            targetMarker
                .bindPopup(
                    `<div style="text-align:center;max-width:210px;font-family:sans-serif">
                        <img src="${escHtml(photoUrl)}" style="width:100%;height:110px;object-fit:cover;border-radius:8px;margin-bottom:6px;display:block"/>
                        <b style="font-size:13px;color:#0f172a">${escHtml(title)}</b><br/>
                        ${snippet ? `<p style="font-size:11px;color:#475569;margin:3px 0">${escHtml(snippet)}</p>` : ''}
                        <span style="font-size:10px;color:#94a3b8">${lat.toFixed(4)}, ${lng.toFixed(4)}</span>
                    </div>`,
                    { maxWidth: 250 }
                )
                .openPopup();
        }
    }

    // Explore Nearest Tourist Destinations around Selected Hotel (Mid Point)
    async function exploreAroundHotel(hotel, radKm = radiusKm) {
        const map = mapRef.current;
        if (!map) return;

        setSelectedHotel(hotel);
        setNearbyLoading(true);
        setNearbySpots([]);

        spotMarkersRef.current.forEach((m) => map.removeLayer(m));
        spotMarkersRef.current = [];
        if (radiusCircleRef.current) map.removeLayer(radiusCircleRef.current);

        const circle = L.circle([hotel.lat, hotel.lng], {
            radius: radKm * 1000,
            color: '#d97706',
            fillColor: '#f59e0b',
            fillOpacity: 0.1,
            weight: 2,
            dashArray: '6,6',
            interactive: false,
        }).addTo(map);
        radiusCircleRef.current = circle;
        map.fitBounds(circle.getBounds(), { padding: [50, 50] });

        const hotelPos = L.latLng(hotel.lat, hotel.lng);
        const found = [];

        // 1. Admin custom tourist spots inside radius
        customSpots.forEach((s) => {
            const d = hotelPos.distanceTo(L.latLng(s.lat, s.lng));
            if (d <= radKm * 1000) {
                found.push({
                    title: s.name,
                    lat: s.lat,
                    lng: s.lng,
                    dist: d,
                    photo: s.photo_url || '',
                    desc: s.description || s.category || 'Curated Attraction',
                });
            }
        });

        // 2. Wikipedia Geosearch nearby landmarks with photos & distances
        try {
            const wikiRadius = Math.min(radKm * 1000, 10000);
            const res = await fetch(
                `https://en.wikipedia.org/w/api.php?action=query&generator=geosearch&ggscoord=${hotel.lat}|${hotel.lng}&ggsradius=${wikiRadius}&ggslimit=25&prop=coordinates|pageimages|extracts&piprop=thumbnail&pithumbsize=450&exintro=1&explaintext=1&exchars=140&format=json&origin=*`
            );
            const dat = await res.json();
            const pages = dat?.query?.pages || {};
            Object.values(pages).forEach((p) => {
                if (!p.coordinates?.length) return;
                const sLat = p.coordinates[0].lat;
                const sLng = p.coordinates[0].lon;
                const d = hotelPos.distanceTo(L.latLng(sLat, sLng));
                if (d < 80) return;
                if (!found.some((x) => x.title.toLowerCase() === p.title.toLowerCase())) {
                    found.push({
                        title: p.title,
                        lat: sLat,
                        lng: sLng,
                        dist: d,
                        photo: p.thumbnail?.source || '',
                        desc: p.extract ? p.extract.replace(/\s+/g, ' ').trim() : '',
                    });
                }
            });
        } catch {}

        found.sort((a, b) => {
            if ((a.photo ? 1 : 0) !== (b.photo ? 1 : 0)) return (b.photo ? 1 : 0) - (a.photo ? 1 : 0);
            return a.dist - b.dist;
        });

        const top = found.slice(0, 14);
        setNearbySpots(top);
        setNearbyLoading(false);

        top.forEach((sp, idx) => {
            // Skip creating duplicate purple marker if this spot is already an Admin-pinned Tourist Spot
            const isAdminSpot = customSpots.some((cs) => Math.abs(cs.lat - sp.lat) < 0.0002 && Math.abs(cs.lng - sp.lng) < 0.0002);
            if (isAdminSpot) return;

            const sm = L.marker([sp.lat, sp.lng], {
                icon: L.divIcon({
                    html: '<div class="tPin"><i class="fa-solid fa-camera"></i></div>',
                    className: '',
                    iconSize: [30, 30],
                    iconAnchor: [15, 15],
                }),
            }).addTo(map);

            sm.bindPopup(`
                <div style="text-align:center;max-width:210px;font-family:sans-serif">
                    ${sp.photo ? `<img src="${escHtml(sp.photo)}" style="width:100%;height:105px;object-fit:cover;border-radius:8px;margin-bottom:6px;display:block"/>` : ''}
                    <b style="font-size:13px;color:#0f172a">${escHtml(sp.title)}</b><br/>
                    <span style="font-size:11px;color:#059669;font-weight:700">${fmtDist(sp.dist)} from ${escHtml(hotel.name)}</span><br/>
                    <button id="pop-spot-${idx}" style="margin-top:6px;width:100%;padding:6px;border:none;border-radius:8px;background:#10b981;color:#fff;font-weight:700;font-size:11px;cursor:pointer">
                        Route from Hotel
                    </button>
                    <button id="pop-spot-ab-${idx}" style="margin-top:4px;width:100%;padding:5px;border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;color:#334155;font-weight:700;font-size:11px;cursor:pointer">
                        Pick as Point A / B
                    </button>
                </div>
            `);
            sm.on('popupopen', () => {
                const btn = document.getElementById(`pop-spot-${idx}`);
                if (btn) btn.onclick = () => routeHotelToSpot(hotel, sp);
                const abBtn = document.getElementById(`pop-spot-ab-${idx}`);
                if (abBtn) {
                    abBtn.onclick = () => {
                        sm.closePopup();
                        pickPointInTwoMode([sp.lat, sp.lng], sp.title, sp.photo || '', sp.desc || '');
                    };
                }
            });
            spotMarkersRef.current.push(sm);
        });
    }

    function clearHotelExplore() {
        setSelectedHotel(null);
        setNearbySpots([]);
        if (radiusCircleRef.current && mapRef.current) {
            mapRef.current.removeLayer(radiusCircleRef.current);
            radiusCircleRef.current = null;
        }
        spotMarkersRef.current.forEach((m) => mapRef.current?.removeLayer(m));
        spotMarkersRef.current = [];
    }

    function routeHotelToSpot(hotel, spot) {
        setMode('two');
        modeRef.current = 'two';
        ptARef.current = [hotel.lat, hotel.lng];
        ptBRef.current = [spot.lat, spot.lng];
        placeMarkerA(ptARef.current, `🏨 ${hotel.name}`);
        placeMarkerB(ptBRef.current, spot.title);
        setHotelsOpen(false);
        calcRoute();
        if (spot.photo) {
            applyPhoto(spot.title, spot.photo, spot.desc, spot.lat, spot.lng, mrkBRef.current);
        } else {
            fetchPlacePhoto(spot.lat, spot.lng, spot.title, mrkBRef.current);
        }
    }

    function routeToAdminSpot(spot) {
        const hotel = selectedHotelRef.current;
        if (hotel) {
            routeHotelToSpot(hotel, {
                title: spot.name,
                lat: spot.lat,
                lng: spot.lng,
                photo: spot.photo_url || '',
                desc: spot.description || spot.category || '',
            });
            return;
        }

        const start = userPosRef.current
            ? [userPosRef.current.lat, userPosRef.current.lng]
            : [6.9271, 79.8612];
        const startTitle = userPosRef.current ? 'My Location' : 'Colombo (Start)';

        setMode(userPosRef.current ? 'gps' : 'two');
        modeRef.current = userPosRef.current ? 'gps' : 'two';
        ptARef.current = start;
        ptBRef.current = [spot.lat, spot.lng];
        placeMarkerA(start, startTitle);
        placeMarkerB(ptBRef.current, spot.name);
        setHotelsOpen(false);
        calcRoute();
        if (spot.photo_url) {
            applyPhoto(spot.name, spot.photo_url, spot.description || '', spot.lat, spot.lng, mrkBRef.current);
        } else {
            fetchPlacePhoto(spot.lat, spot.lng, spot.name, mrkBRef.current);
        }
    }

    // Clear / Mode
    function pickPointInTwoMode(ll, label, photo, desc) {
        if (modeRef.current !== 'two') {
            setMode('two');
            modeRef.current = 'two';
            clearPoints();
        }
        if (!ptARef.current) {
            ptARef.current = ll;
            placeMarkerA(ll, label || 'Point A');
            setTip(`Point A: ${label || 'Selected'}. Now click another place or pin for Point B.`);
        } else if (!ptBRef.current) {
            ptBRef.current = ll;
            placeMarkerB(ll, label || 'Point B');
            setHotelsOpen(false);
            calcRoute();
            setTip('');
            if (photo) {
                applyPhoto(label || 'Point B', photo, desc || '', ll[0], ll[1], mrkBRef.current);
            } else {
                fetchPlacePhoto(ll[0], ll[1], label || '', mrkBRef.current);
            }
        } else {
            clearPoints();
            ptARef.current = ll;
            placeMarkerA(ll, label || 'Point A');
            setTip(`Point A: ${label || 'Selected'}. Now click another place or pin for Point B.`);
        }
    }

    function clearPoints() {
        stopSim();
        const map = mapRef.current;
        if (map) {
            if (mrkARef.current) { map.removeLayer(mrkARef.current); mrkARef.current = null; }
            if (mrkBRef.current) { map.removeLayer(mrkBRef.current); mrkBRef.current = null; }
            if (routeLineRef.current) { map.removeLayer(routeLineRef.current); routeLineRef.current = null; }
        }
        ptARef.current = null;
        ptBRef.current = null;
        routeCoordsRef.current = [];
        roadDistRef.current = 0;
        directDistRef.current = 0;
        setRouteSteps([]);
        setPlaceHero(null);
        setCardVisible(false);
    }

    function switchMode(nextMode) {
        setMode(nextMode);
        modeRef.current = nextMode;
        clearPoints();
        if (nextMode === 'gps') {
            if (userPosRef.current) {
                const start = [userPosRef.current.lat, userPosRef.current.lng];
                ptARef.current = start;
                placeMarkerA(start, 'My Location');
                setTip('Search above or click on map for destination');
            } else {
                setTip('Waiting for GPS... Allow location access or use Pick 2 Places / Hotels');
            }
        } else {
            setTip('Search above or click on map to set Point A');
        }
    }

    function resetAll(e) {
        if (e) e.stopPropagation();
        clearPoints();
        setSearchQ('');
        setSearchItems([]);
        setSearchHotelMatches([]);
        setAreaPlace(null);
        setHotelFilter('');
        setTip('');
        setCardMin(true);
        setMode('gps');
        modeRef.current = 'gps';
    }

    // Simulation Engine
    function startSim() {
        if (!routeCoordsRef.current.length) return;
        simRunningRef.current = true;
        setSimState('running');
        const v = VEHICLES[vehicleRef.current];
        const map = mapRef.current;
        if (map && !simMrkRef.current) {
            simMrkRef.current = L.marker(routeCoordsRef.current[0], {
                zIndexOffset: 1000,
                icon: L.divIcon({
                    html: `<div class="vPin" style="background:${v.color}"><i class="${v.icon}"></i></div>`,
                    className: '',
                    iconSize: [42, 42],
                    iconAnchor: [21, 21],
                }),
            }).addTo(map);
        }
        simLastRef.current = performance.now();
        simRafRef.current = requestAnimationFrame(simStep);
    }

    function pauseSim() {
        simRunningRef.current = false;
        setSimState('paused');
        if (simRafRef.current) cancelAnimationFrame(simRafRef.current);
    }

    function stopSim() {
        simRunningRef.current = false;
        if (simRafRef.current) cancelAnimationFrame(simRafRef.current);
        if (simMrkRef.current && mapRef.current) {
            mapRef.current.removeLayer(simMrkRef.current);
            simMrkRef.current = null;
        }
        simProgRef.current = 0;
        setSimState('idle');
        setSimPct(0);
        setSimLeft('--');
        setActiveStepIdx(0);
    }

    function simStep(ts) {
        if (!simRunningRef.current) return;
        const dt = ts - simLastRef.current;
        simLastRef.current = ts;
        const v = VEHICLES[vehicleRef.current];
        const totalM = roadDistRef.current || directDistRef.current || 5000;
        const baseSecs = Math.max(10, totalM / ((v.speed * 1000) / 3600));
        const animSecs = Math.min(60, Math.max(15, baseSecs * 0.15)) / simSpdRef.current;

        simProgRef.current += dt / 1000 / animSecs;
        if (simProgRef.current >= 1) {
            simProgRef.current = 1;
            updateSimDisplay(1);
            simRunningRef.current = false;
            setSimState('done');
            simMrkRef.current?.bindPopup('<b>🎉 Arrived!</b>').openPopup();
            return;
        }

        updateSimDisplay(simProgRef.current);
        simRafRef.current = requestAnimationFrame(simStep);
    }

    function updateSimDisplay(p) {
        const coords = routeCoordsRef.current;
        const n = coords.length;
        if (!n) return;
        const ei = p * (n - 1);
        const i = Math.floor(ei);
        const f = ei - i;
        const p1 = coords[i];
        const p2 = coords[Math.min(i + 1, n - 1)];
        const lat = p1[0] + (p2[0] - p1[0]) * f;
        const lng = p1[1] + (p2[1] - p1[1]) * f;
        const hdg = calcBearing(p1[0], p1[1], p2[0], p2[1]);
        const v = VEHICLES[vehicleRef.current];

        if (simMrkRef.current) {
            simMrkRef.current.setLatLng([lat, lng]);
            simMrkRef.current.setIcon(
                L.divIcon({
                    html: `<div class="vPin" style="background:${v.color};transform:rotate(${hdg}deg)"><i class="${v.icon}"></i></div>`,
                    className: '',
                    iconSize: [42, 42],
                    iconAnchor: [21, 21],
                })
            );
        }

        setSimPct(Math.round(p * 100));
        const rem = Math.max(0, (roadDistRef.current || directDistRef.current || 0) * (1 - p));
        setSimLeft(`${fmtDist(rem)} left`);

        const cum = stepCumDistRef.current;
        if (cum.length) {
            const travelled = (roadDistRef.current || directDistRef.current || 1) * p;
            let idx = 0;
            for (let k = cum.length - 1; k >= 0; k--) {
                if (travelled >= cum[k]) {
                    idx = k;
                    break;
                }
            }
            setActiveStepIdx(idx);
        }
    }

    // GPS & Fallback
    function startGPS() {
        if (!('geolocation' in navigator)) {
            setStatus({ msg: 'GPS not supported', kind: 'err' });
            return;
        }
        setStatus({ msg: 'Requesting location...', kind: '' });

        navigator.geolocation.watchPosition(
            (pos) => {
                const { latitude: lat, longitude: lng, accuracy: acc } = pos.coords;
                userPosRef.current = { lat, lng, acc };
                const map = mapRef.current;
                if (!map) return;

                if (!userMrkRef.current) {
                    userMrkRef.current = L.marker([lat, lng]).addTo(map).bindTooltip('<b>You are here!</b>');
                } else {
                    userMrkRef.current.setLatLng([lat, lng]);
                }

                if (!accCircleRef.current) {
                    accCircleRef.current = L.circle([lat, lng], {
                        radius: acc,
                        color: '#2563eb',
                        fillColor: '#3b82f6',
                        fillOpacity: 0.15,
                        weight: 2,
                    }).addTo(map);
                } else {
                    accCircleRef.current.setLatLng([lat, lng]);
                    accCircleRef.current.setRadius(acc);
                }

                if (firstFixRef.current) {
                    map.setView([lat, lng], 14);
                    firstFixRef.current = false;
                }

                if (modeRef.current === 'gps' && ptBRef.current && !simRunningRef.current) {
                    ptARef.current = [lat, lng];
                    placeMarkerA([lat, lng], 'My Location');
                    calcRoute();
                }

                setStatus({ msg: `Live: ${lat.toFixed(4)}, ${lng.toFixed(4)} (±${Math.round(acc)}m)`, kind: 'ok' });
            },
            (err) => {
                if (err.code === 1) {
                    setStatus({ msg: 'Location permission denied', kind: 'err' });
                } else {
                    setStatus({ msg: 'GPS unavailable — using IP location...', kind: '' });
                    ipFallback();
                }
            },
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 1000 }
        );
    }

    async function ipFallback() {
        try {
            const res = await fetch('https://ipapi.co/json/');
            const d = await res.json();
            if (d.latitude && d.longitude && mapRef.current) {
                userPosRef.current = { lat: d.latitude, lng: d.longitude, acc: 2000 };
                if (!userMrkRef.current) {
                    userMrkRef.current = L.marker([d.latitude, d.longitude])
                        .addTo(mapRef.current)
                        .bindTooltip('<b>Approx. Location</b>');
                }
                if (firstFixRef.current) {
                    mapRef.current.setView([d.latitude, d.longitude], 12);
                    firstFixRef.current = false;
                }
                setStatus({ msg: `Approx: ${d.city}, ${d.country_name}`, kind: 'ok' });
            }
        } catch {
            setStatus({ msg: 'Could not get location', kind: 'err' });
        }
    }

    function goToMe() {
        if (userPosRef.current && mapRef.current) {
            mapRef.current.setView([userPosRef.current.lat, userPosRef.current.lng], 15);
            userMrkRef.current?.openPopup();
        } else {
            startGPS();
        }
    }

    const activeVeh = VEHICLES[vehicle];

    const AREA_RADIUS_METERS = 35000;
    const areaEnrichedHotels = hotels.map((h) => {
        const distToArea = areaPlace ? haversineMeters(areaPlace.lat, areaPlace.lng, h.lat, h.lng) : null;
        return { ...h, _distToArea: distToArea };
    });

    const qHotelFilter = hotelFilter.trim().toLowerCase();
    const textFilteredHotels = qHotelFilter
        ? areaEnrichedHotels.filter(
              (h) =>
                  (h.name || '').toLowerCase().includes(qHotelFilter) ||
                  (h.city || '').toLowerCase().includes(qHotelFilter) ||
                  (h.category || '').toLowerCase().includes(qHotelFilter) ||
                  (h.description || '').toLowerCase().includes(qHotelFilter)
          )
        : areaEnrichedHotels;

    const areaNearbyMatches = areaPlace
        ? textFilteredHotels
              .filter(
                  (h) =>
                      (h._distToArea !== null && h._distToArea <= AREA_RADIUS_METERS) ||
                      (h.city || '').toLowerCase().includes(areaPlace.name.toLowerCase()) ||
                      (h.name || '').toLowerCase().includes(areaPlace.name.toLowerCase())
              )
              .sort((a, b) => (a._distToArea ?? 0) - (b._distToArea ?? 0))
        : [];

    const displayedHotels = areaPlace
        ? areaNearbyMatches.length > 0
            ? areaNearbyMatches
            : [...textFilteredHotels].sort((a, b) => (a._distToArea ?? 0) - (b._distToArea ?? 0))
        : textFilteredHotels;

    return (
        <div className="relative h-dvh w-screen overflow-hidden select-none">
            {/* TOP-RIGHT PORTALS & VISITOR ACCOUNT (Desktop) */}
            <div className="hidden lg:flex items-center gap-1.5 absolute top-3 right-3 z-[1000] bg-white/95 px-2.5 py-1.5 rounded-full shadow-lg border border-slate-200 text-xs">
                {visitorUser ? (
                    <>
                        <span className="font-bold text-blue-700 px-2 flex items-center gap-1">
                            <i className="fa-solid fa-user-check" /> {visitorUser.name}
                        </span>
                        <button
                            onClick={handleVisitorLogout}
                            className="px-2 py-1 rounded-full bg-red-50 hover:bg-red-100 text-red-700 font-bold cursor-pointer"
                        >
                            Sign Out
                        </button>
                    </>
                ) : (
                    <Link
                        to="/login"
                        className="px-2.5 py-1 rounded-full bg-blue-600 hover:bg-blue-700 text-white font-bold flex items-center gap-1"
                    >
                        <i className="fa-solid fa-user" /> Sign In
                    </Link>
                )}
                <Link
                    to="/owner/login"
                    className="px-2.5 py-1 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold flex items-center gap-1"
                >
                    <i className="fa-solid fa-hotel" /> Owner
                </Link>
                <Link
                    to="/admin/login"
                    className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold flex items-center gap-1"
                >
                    <i className="fa-solid fa-user-shield" /> Admin
                </Link>
            </div>

            {/* TOP SEARCH + SMART TRAVEL TRAY */}
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-[1000] w-[96%] max-w-[630px] flex flex-col gap-2">
                <div className="relative">
                    <div className="flex items-center bg-white rounded-full px-3.5 py-2 gap-2 shadow-lg border-2 border-transparent focus-within:border-blue-600">
                        <i className="fa-solid fa-magnifying-glass text-blue-600 text-sm shrink-0" />
                        <input
                            type="text"
                            value={searchQ}
                            onChange={(e) => setSearchQ(e.target.value)}
                            placeholder="Search Sri Lanka place or area hotels..."
                            className="flex-1 bg-transparent outline-none text-sm text-slate-900 min-w-0"
                        />
                        {searchQ && (
                            <button
                                onClick={() => { setSearchQ(''); setSearchItems([]); setSearchHotelMatches([]); }}
                                className="text-slate-400 hover:text-slate-700 text-sm px-1 cursor-pointer"
                            >
                                <i className="fa-solid fa-xmark" />
                            </button>
                        )}
                        <button
                            onClick={() => { setHotelsOpen(!hotelsOpen); setTrayOpen(false); setMobileMenuOpen(false); }}
                            className={`px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 border shrink-0 cursor-pointer transition ${
                                hotelsOpen
                                    ? 'bg-amber-600 text-white border-amber-700 shadow'
                                    : 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100'
                            }`}
                        >
                            <i className="fa-solid fa-hotel" />
                            <span className="hidden sm:inline">Hotels</span>
                        </button>
                        <button
                            onClick={() => { setTrayOpen(!trayOpen); setHotelsOpen(false); setMobileMenuOpen(false); }}
                            className={`px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 border shrink-0 cursor-pointer transition ${
                                trayOpen
                                    ? 'bg-blue-600 text-white border-blue-700 shadow'
                                    : 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100'
                            }`}
                        >
                            <i className={activeVeh.icon} />
                            <span className="hidden sm:inline">{activeVeh.name}</span>
                            <i className={`fa-solid fa-chevron-down text-[10px] transition-transform ${trayOpen ? 'rotate-180' : ''}`} />
                        </button>
                        <button
                            onClick={() => { setMobileMenuOpen(!mobileMenuOpen); setTrayOpen(false); setHotelsOpen(false); }}
                            title="Account & Portals"
                            className={`lg:hidden w-8 h-8 rounded-full text-xs font-bold flex items-center justify-center border shrink-0 cursor-pointer transition ${
                                mobileMenuOpen
                                    ? 'bg-slate-800 text-white border-slate-800'
                                    : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                            }`}
                        >
                            <i className="fa-solid fa-user-circle" />
                        </button>
                    </div>

                    {mobileMenuOpen && (
                        <div className="lg:hidden absolute right-0 top-[calc(100%+6px)] w-52 bg-white rounded-2xl shadow-2xl border border-slate-200 p-2 z-[1003] flex flex-col gap-1 text-xs">
                            {visitorUser ? (
                                <div className="flex items-center justify-between px-2.5 py-1.5 bg-blue-50 rounded-xl">
                                    <span className="font-bold text-blue-800 truncate">{visitorUser.name}</span>
                                    <button
                                        onClick={() => { setMobileMenuOpen(false); handleVisitorLogout(); }}
                                        className="text-red-600 font-bold cursor-pointer ml-2"
                                    >
                                        Sign Out
                                    </button>
                                </div>
                            ) : (
                                <Link
                                    to="/login"
                                    onClick={() => setMobileMenuOpen(false)}
                                    className="px-3 py-2 rounded-xl hover:bg-blue-50 text-blue-700 font-bold flex items-center gap-2"
                                >
                                    <i className="fa-solid fa-user" /> Visitor Sign In / Register
                                </Link>
                            )}
                            <Link
                                to="/owner/login"
                                onClick={() => setMobileMenuOpen(false)}
                                className="px-3 py-2 rounded-xl hover:bg-emerald-50 text-emerald-800 font-bold flex items-center gap-2"
                            >
                                <i className="fa-solid fa-hotel" /> Hotel Owner Portal
                            </Link>
                            <Link
                                to="/admin/login"
                                onClick={() => setMobileMenuOpen(false)}
                                className="px-3 py-2 rounded-xl hover:bg-slate-100 text-slate-700 font-bold flex items-center gap-2"
                            >
                                <i className="fa-solid fa-user-shield" /> System Admin Login
                            </Link>
                        </div>
                    )}

                    {(searchHotelMatches.length > 0 || searchItems.length > 0) && (
                        <div className="absolute left-0 right-0 top-[calc(100%+6px)] bg-white rounded-2xl shadow-2xl border border-slate-200 max-h-80 overflow-y-auto z-[1002]">
                            {searchHotelMatches.length > 0 && (
                                <div className="border-b border-slate-200">
                                    <div className="px-4 py-1.5 bg-amber-50 text-[10px] font-extrabold uppercase text-amber-900 flex items-center justify-between">
                                        <span><i className="fa-solid fa-hotel mr-1" /> Area Hotels ({searchHotelMatches.length})</span>
                                        <span className="text-amber-700 font-semibold">Tap to view packages</span>
                                    </div>
                                    {searchHotelMatches.map((h) => (
                                        <button
                                            key={`sh-${h.id}`}
                                            onClick={() => onPickSearchHotel(h)}
                                            className="w-full text-left flex items-center justify-between gap-2 px-4 py-2 hover:bg-amber-50/70 border-b border-slate-100 last:border-none cursor-pointer"
                                        >
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <i className="fa-solid fa-hotel text-amber-600 shrink-0" />
                                                <div className="min-w-0">
                                                    <div className="text-sm font-bold text-slate-900 truncate">{h.name}</div>
                                                    <div className="text-xs text-slate-500 truncate">
                                                        {h.city || h.category}
                                                        {h._dist !== null && ` · ${fmtDist(h._dist)} from ${h._refLabel}`}
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="shrink-0 text-right">
                                                {h.price_lkr > 0 && (
                                                    <div className="text-[11px] font-extrabold text-amber-700">
                                                        LKR {Number(h.price_lkr).toLocaleString()}
                                                    </div>
                                                )}
                                                {Array.isArray(h.packages) && h.packages.length > 0 && (
                                                    <div className="text-[10px] font-bold text-emerald-700">
                                                        {h.packages.length} Pkg{h.packages.length > 1 ? 's' : ''}
                                                    </div>
                                                )}
                                            </div>
                                        </button>
                                    ))}
                                </div>
                            )}
                            {searchItems.length > 0 && (
                                <div>
                                    <div className="px-4 py-1.5 bg-slate-50 text-[10px] font-extrabold uppercase text-slate-500">
                                        <i className="fa-solid fa-location-dot mr-1 text-blue-600" /> Places (Get Directions & Area Hotels)
                                    </div>
                                    {searchItems.map((it) => (
                                        <button
                                            key={it.id}
                                            onClick={() => onPickSearch(it)}
                                            className="w-full text-left flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50 border-b border-slate-100 last:border-none cursor-pointer"
                                        >
                                            <i className="fa-solid fa-location-dot text-blue-600" />
                                            <div className="min-w-0">
                                                <div className="text-sm font-bold text-slate-900 truncate">{it.name}</div>
                                                <div className="text-xs text-slate-500 truncate">{it.sub}</div>
                                            </div>
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Area Hotels Quick Pill after picking a searched place */}
                {areaPlace && !hotelsOpen && (
                    <div className="flex items-center justify-center gap-1.5">
                        <button
                            onClick={() => { setDrawerTab('hotels'); setHotelsOpen(true); setTrayOpen(false); }}
                            className="px-3.5 py-1.5 rounded-full bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-extrabold shadow-md flex items-center gap-1.5 cursor-pointer"
                        >
                            <i className="fa-solid fa-hotel" />
                            <span>
                                {areaNearbyMatches.length > 0
                                    ? `${areaNearbyMatches.length} Hotel${areaNearbyMatches.length > 1 ? 's' : ''} near ${areaPlace.name}`
                                    : `See Hotels near ${areaPlace.name}`}
                            </span>
                        </button>
                        <button
                            onClick={() => setAreaPlace(null)}
                            className="w-6 h-6 rounded-full bg-white/95 hover:bg-red-100 text-slate-600 hover:text-red-700 text-xs shadow border border-slate-200 flex items-center justify-center cursor-pointer"
                            title="Clear area filter"
                        >
                            <i className="fa-solid fa-xmark" />
                        </button>
                    </div>
                )}

                {/* Collapsible Smart Travel Tray */}
                {trayOpen && (
                    <div className="flex flex-col gap-2">
                        <div className="bg-white/95 rounded-2xl px-2.5 py-2 flex gap-1.5 overflow-x-auto shadow-md">
                            {Object.entries(VEHICLES).map(([k, v]) => (
                                <button
                                    key={k}
                                    onClick={() => {
                                        setVehicle(k);
                                        vehicleRef.current = k;
                                        if (ptARef.current && ptBRef.current) updateMetrics(k);
                                    }}
                                    className={`shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition ${
                                        vehicle === k
                                            ? 'bg-blue-600 text-white shadow'
                                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                    }`}
                                >
                                    <i className={v.icon} /> {v.name}
                                </button>
                            ))}
                        </div>

                        <div className="flex gap-2">
                            <button
                                onClick={() => switchMode('gps')}
                                className={`flex-1 py-2 px-3 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 border shadow-sm cursor-pointer ${
                                    mode === 'gps' ? 'bg-emerald-500 text-white border-emerald-500' : 'bg-white text-slate-700 border-slate-200'
                                }`}
                            >
                                <i className="fa-solid fa-route" /> From My Location
                            </button>
                            <button
                                onClick={() => switchMode('two')}
                                className={`flex-1 py-2 px-3 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 border shadow-sm cursor-pointer ${
                                    mode === 'two' ? 'bg-emerald-500 text-white border-emerald-500' : 'bg-white text-slate-700 border-slate-200'
                                }`}
                            >
                                <i className="fa-solid fa-arrows-left-right" /> Pick 2 Places
                            </button>
                            <button
                                onClick={resetAll}
                                className="px-3.5 py-2 rounded-full bg-red-100 hover:bg-red-200 text-red-700 border border-red-200 text-xs font-bold cursor-pointer"
                                title="Reset Route"
                            >
                                <i className="fa-solid fa-trash-can" />
                            </button>
                        </div>

                        <div className="flex items-center justify-between bg-white/95 rounded-full px-4 py-1.5 shadow text-xs text-slate-700">
                            <div className="flex items-center gap-2 truncate">
                                <span
                                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                                        status.kind === 'ok' ? 'gps-dot-ok' : status.kind === 'err' ? 'bg-red-500' : 'bg-amber-500'
                                    }`}
                                />
                                <span className="truncate font-medium">{status.msg}</span>
                            </div>
                            <button onClick={goToMe} className="px-2.5 py-1 rounded-full border border-slate-200 font-bold text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0">
                                <i className="fa-solid fa-location-crosshairs" /> Me
                            </button>
                        </div>
                    </div>
                )}

                {tip && (
                    <div className="bg-blue-50 border border-dashed border-blue-300 text-blue-800 rounded-xl px-3 py-1.5 text-xs font-semibold text-center shadow-sm">
                        {tip}
                    </div>
                )}
            </div>

            {/* PUBLIC HOTELS & TOURIST DESTINATIONS DRAWER (NO ADMIN UI!) */}
            {hotelsOpen && (
                <div className="absolute top-[68px] left-1/2 -translate-x-1/2 z-[1001] w-[96%] max-w-[630px] max-h-[calc(100dvh-88px)] bg-white/98 rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
                    <div className="bg-slate-900 text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                            <button
                                onClick={() => setDrawerTab('hotels')}
                                className={`px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                                    drawerTab === 'hotels'
                                        ? 'bg-amber-500 text-slate-950'
                                        : 'bg-white/10 text-slate-200 hover:bg-white/20'
                                }`}
                            >
                                <i className="fa-solid fa-hotel" /> Hotels ({hotels.length})
                            </button>
                            <button
                                onClick={() => setDrawerTab('spots')}
                                className={`px-3 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                                    drawerTab === 'spots'
                                        ? 'bg-violet-500 text-white'
                                        : 'bg-white/10 text-slate-200 hover:bg-white/20'
                                }`}
                            >
                                <i className="fa-solid fa-landmark" /> Tourist Spots ({customSpots.length})
                            </button>
                        </div>
                        <div className="flex items-center gap-1.5">
                            {visitorUser ? (
                                <button
                                    onClick={handleVisitorLogout}
                                    className="px-2.5 py-1 rounded-full bg-white/15 hover:bg-red-500 text-[11px] font-bold cursor-pointer"
                                    title={`Signed in as ${visitorUser.name}`}
                                >
                                    {visitorUser.name.split(' ')[0]} · Out
                                </button>
                            ) : (
                                <Link
                                    to="/login"
                                    className="px-2.5 py-1 rounded-full bg-blue-600 hover:bg-blue-500 text-[11px] font-bold"
                                >
                                    Sign In
                                </Link>
                            )}
                            <Link
                                to="/owner/login"
                                className="px-2.5 py-1 rounded-full bg-emerald-600 hover:bg-emerald-500 text-[11px] font-bold"
                            >
                                Owner
                            </Link>
                            <Link
                                to="/admin/login"
                                className="px-2.5 py-1 rounded-full bg-white/15 hover:bg-white/25 text-[11px] font-bold"
                            >
                                Admin
                            </Link>
                            <button
                                onClick={() => setHotelsOpen(false)}
                                className="w-7 h-7 rounded-full bg-white/15 hover:bg-red-500 flex items-center justify-center text-xs cursor-pointer"
                            >
                                <i className="fa-solid fa-xmark" />
                            </button>
                        </div>
                    </div>

                    <div className="p-4 overflow-y-auto space-y-4">
                        {drawerTab === 'spots' ? (
                            <div className="space-y-3">
                                <div className="text-xs font-extrabold uppercase text-slate-500">
                                    Featured Tourist Destinations ({customSpots.length})
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    {customSpots.map((s) => (
                                        <div
                                            key={s.id}
                                            className="rounded-xl border border-slate-200 bg-white hover:border-violet-400 overflow-hidden flex flex-col transition"
                                        >
                                            <div className="h-24 bg-violet-950 relative flex items-center justify-center text-violet-300 overflow-hidden">
                                                <i className="fa-solid fa-landmark text-2xl" />
                                                {s.photo_url && (
                                                    <img
                                                        src={s.photo_url}
                                                        alt={s.name}
                                                        onError={(e) => { e.currentTarget.style.display = 'none'; }}
                                                        className="absolute inset-0 w-full h-full object-cover"
                                                    />
                                                )}
                                                <span className="absolute bottom-2 left-2 bg-white/90 text-slate-900 text-[10px] font-bold px-2 py-0.5 rounded">
                                                    {s.category || 'Attraction'}
                                                </span>
                                            </div>
                                            <div className="p-2.5 flex-1 flex flex-col gap-1">
                                                <div className="text-sm font-extrabold text-slate-900 truncate">{s.name}</div>
                                                {s.description && <p className="text-[11px] text-slate-600 line-clamp-2">{s.description}</p>}
                                                <div className="mt-auto pt-1.5 flex gap-1.5">
                                                    <button
                                                        onClick={() => {
                                                            setHotelsOpen(false);
                                                            mapRef.current?.setView([s.lat, s.lng], 15);
                                                        }}
                                                        className="flex-1 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                                                    >
                                                        View Pin
                                                    </button>
                                                    <button
                                                        onClick={() => routeToAdminSpot(s)}
                                                        className="flex-1 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold cursor-pointer"
                                                    >
                                                        Directions
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ) : (
                            <>
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-xs font-extrabold uppercase text-slate-500">
                                        {areaPlace
                                            ? areaNearbyMatches.length > 0
                                                ? `Hotels near ${areaPlace.name} (${displayedHotels.length})`
                                                : `No hotels within 35 km of ${areaPlace.name} — All by distance`
                                            : `Select Hotel / Mid-Point (${displayedHotels.length})`}
                                    </span>
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        {areaPlace && (
                                            <button
                                                onClick={() => setAreaPlace(null)}
                                                className="px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-bold cursor-pointer"
                                            >
                                                Show All ({hotels.length})
                                            </button>
                                        )}
                                        {selectedHotel && (
                                            <>
                                                <button
                                                    onClick={() => { switchMode('two'); setHotelsOpen(false); }}
                                                    className="px-2.5 py-1 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-emerald-800 text-xs font-bold cursor-pointer flex items-center gap-1"
                                                    title="Pick any 2 places inside or around this circle"
                                                >
                                                    <i className="fa-solid fa-arrows-left-right" /> Pick 2 Places
                                                </button>
                                                <button
                                                    onClick={clearHotelExplore}
                                                    className="px-2.5 py-1 rounded-lg bg-red-100 text-red-700 text-xs font-bold cursor-pointer"
                                                >
                                                    Clear Circle
                                                </button>
                                            </>
                                        )}
                                    </div>
                                </div>

                                <div className="relative">
                                    <i className="fa-solid fa-magnifying-glass text-slate-400 text-xs absolute left-3 top-1/2 -translate-y-1/2" />
                                    <input
                                        type="text"
                                        value={hotelFilter}
                                        onChange={(e) => setHotelFilter(e.target.value)}
                                        placeholder="Filter hotels by city, area, or name (e.g. Kandy, Galle)..."
                                        className="w-full pl-8 pr-8 py-1.5 rounded-xl border border-slate-300 text-xs outline-none focus:border-amber-500"
                                    />
                                    {hotelFilter && (
                                        <button
                                            onClick={() => setHotelFilter('')}
                                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 text-xs cursor-pointer"
                                        >
                                            <i className="fa-solid fa-xmark" />
                                        </button>
                                    )}
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    {displayedHotels.map((h) => {
                                        const isSel = selectedHotel && String(selectedHotel.id) === String(h.id);
                                        return (
                                            <div
                                                key={h.id}
                                                onClick={() => exploreAroundHotel(h, radiusKm)}
                                                className={`rounded-xl border overflow-hidden cursor-pointer transition flex flex-col ${
                                                    isSel ? 'border-amber-500 bg-amber-50/60 shadow-md' : 'border-slate-200 bg-white hover:border-amber-400'
                                                }`}
                                            >
                                                <div className="h-24 bg-slate-800 relative flex items-center justify-center text-slate-400 overflow-hidden">
                                                    <i className="fa-solid fa-hotel text-2xl" />
                                                    {h.photo_url && (
                                                        <img
                                                            src={h.photo_url}
                                                            alt={h.name}
                                                            onError={(e) => { e.currentTarget.style.display = 'none'; }}
                                                            className="absolute inset-0 w-full h-full object-cover"
                                                        />
                                                    )}
                                                    {h.price_lkr > 0 && (
                                                        <span className="absolute top-2 right-2 bg-slate-950/85 text-amber-400 text-[10px] font-extrabold px-2 py-0.5 rounded-md">
                                                            LKR {Number(h.price_lkr).toLocaleString()}
                                                        </span>
                                                    )}
                                                    <span className="absolute bottom-2 left-2 bg-white/90 text-slate-900 text-[10px] font-bold px-2 py-0.5 rounded">
                                                        {h.category}
                                                    </span>
                                                    <div className="absolute top-2 left-2 flex items-center gap-1">
                                                        {Array.isArray(h.packages) && h.packages.length > 0 && (
                                                            <span className="bg-emerald-600/95 text-white text-[10px] font-extrabold px-2 py-0.5 rounded-md">
                                                                {h.packages.length} Pkg{h.packages.length > 1 ? 's' : ''}
                                                            </span>
                                                        )}
                                                        {Array.isArray(h.posts) && h.posts.length > 0 && (
                                                            <span className="bg-blue-600/95 text-white text-[10px] font-extrabold px-2 py-0.5 rounded-md">
                                                                📸 {h.posts.length}
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                                <div className="p-2.5 flex-1 flex flex-col gap-1">
                                                    <div className="text-sm font-extrabold text-slate-900 truncate">{h.name}</div>
                                                    <div className="text-xs font-semibold text-slate-500 flex items-center justify-between gap-1">
                                                        <span className="truncate">
                                                            <i className="fa-solid fa-location-dot text-amber-600" /> {h.city || `${h.lat.toFixed(3)}, ${h.lng.toFixed(3)}`}
                                                        </span>
                                                        {areaPlace && h._distToArea !== null && (
                                                            <span className="text-[10px] font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded shrink-0">
                                                                {fmtDist(h._distToArea)}
                                                            </span>
                                                        )}
                                                    </div>
                                                    {Array.isArray(h.amenities) && h.amenities.length > 0 && (
                                                        <div className="flex flex-wrap gap-1 pt-0.5">
                                                            {h.amenities.slice(0, 3).map((am) => (
                                                                <span key={am} className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                                    {am}
                                                                </span>
                                                            ))}
                                                            {h.amenities.length > 3 && (
                                                                <span className="text-[10px] font-bold text-slate-400">+{h.amenities.length - 3}</span>
                                                            )}
                                                        </div>
                                                    )}
                                                    {h.description && <p className="text-[11px] text-slate-600 line-clamp-2">{h.description}</p>}
                                                    <div className="mt-auto pt-1.5">
                                                        <span className="block w-full text-center py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold">
                                                            {isSel ? 'Selected Mid-Point' : 'Packages & Nearby Spots'}
                                                        </span>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </>
                        )}

                        {selectedHotel && (
                            <div className="border-t-2 border-dashed border-slate-200 pt-3 space-y-3">
                                {/* HOTEL OWNER PACKAGES & THINGS */}
                                <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3 space-y-2.5">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="text-xs font-extrabold uppercase text-emerald-900 flex items-center gap-1.5">
                                            <i className="fa-solid fa-gift text-emerald-600" />
                                            {selectedHotel.name} — Packages & Facilities
                                        </div>
                                        {selectedHotel.owner?.name && (
                                            <span className="text-[10px] font-bold text-emerald-800 bg-white border border-emerald-200 px-2 py-0.5 rounded-full">
                                                Owner: {selectedHotel.owner.name}
                                            </span>
                                        )}
                                    </div>

                                    {Array.isArray(selectedHotel.amenities) && selectedHotel.amenities.length > 0 && (
                                        <div className="flex flex-wrap gap-1.5">
                                            {selectedHotel.amenities.map((am) => (
                                                <span
                                                    key={am}
                                                    className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white text-emerald-800 border border-emerald-200"
                                                >
                                                    ✓ {am}
                                                </span>
                                            ))}
                                        </div>
                                    )}

                                    {Array.isArray(selectedHotel.packages) && selectedHotel.packages.length > 0 ? (
                                        <div className="space-y-2">
                                            {selectedHotel.packages.map((pkg) => (
                                                <div
                                                    key={pkg.id}
                                                    className="flex items-start gap-2.5 p-2 rounded-xl bg-white border border-emerald-200/80 shadow-xs"
                                                >
                                                    <div className="w-16 h-14 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 overflow-hidden">
                                                        {pkg.photo_url ? (
                                                            <img src={pkg.photo_url} alt={pkg.title} className="w-full h-full object-cover" />
                                                        ) : (
                                                            <i className="fa-solid fa-gift text-lg" />
                                                        )}
                                                    </div>
                                                    <div className="flex-1 min-w-0">
                                                        <div className="flex flex-wrap items-center justify-between gap-1">
                                                            <span className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">{pkg.title}</span>
                                                            <span className="text-xs font-extrabold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                                                                LKR {Number(pkg.price_lkr).toLocaleString()}
                                                            </span>
                                                        </div>
                                                        <div className="text-[11px] font-semibold text-emerald-700">
                                                            {pkg.duration && <span>{pkg.duration}</span>}
                                                            {pkg.duration && pkg.included_things && <span> · </span>}
                                                            {pkg.included_things && <span>{pkg.included_things}</span>}
                                                        </div>
                                                        {pkg.description && <p className="text-[11px] text-slate-600 line-clamp-2 mt-0.5">{pkg.description}</p>}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <div className="text-[11px] text-slate-500 italic">
                                            No special packages posted by this hotel owner yet.
                                        </div>
                                    )}
                                </div>

                                {/* HOTEL PHOTO POSTS GALLERY */}
                                <div className="bg-blue-50/60 border border-blue-200 rounded-xl p-3 space-y-2.5">
                                    <div className="flex items-center justify-between gap-2">
                                        <div className="text-xs font-extrabold uppercase text-blue-950 flex items-center gap-1.5">
                                            <i className="fa-solid fa-images text-blue-600" />
                                            Hotel Photos & Posts ({Array.isArray(selectedHotel.posts) ? selectedHotel.posts.length : 0})
                                        </div>
                                        {Array.isArray(selectedHotel.posts) && selectedHotel.posts.length > 0 && (
                                            <span className="text-[10px] font-semibold text-blue-700">Tap photo to enlarge</span>
                                        )}
                                    </div>

                                    {Array.isArray(selectedHotel.posts) && selectedHotel.posts.length > 0 ? (
                                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                                            {selectedHotel.posts.map((post) => (
                                                <button
                                                    key={post.id}
                                                    type="button"
                                                    onClick={() => setLightboxPost({ ...post, hotelName: selectedHotel.name })}
                                                    className="text-left rounded-xl overflow-hidden bg-white border border-blue-200/80 hover:border-blue-500 transition flex flex-col cursor-pointer shadow-xs"
                                                >
                                                    <div className="h-24 w-full bg-slate-200 overflow-hidden">
                                                        <img
                                                            src={post.image_url}
                                                            alt={post.title || selectedHotel.name}
                                                            className="w-full h-full object-cover"
                                                        />
                                                    </div>
                                                    {(post.title || post.caption) && (
                                                        <div className="p-1.5">
                                                            {post.title && (
                                                                <div className="text-[11px] font-extrabold text-slate-900 truncate">
                                                                    {post.title}
                                                                </div>
                                                            )}
                                                            {post.caption && (
                                                                <div className="text-[10px] text-slate-600 line-clamp-2">
                                                                    {post.caption}
                                                                </div>
                                                            )}
                                                        </div>
                                                    )}
                                                </button>
                                            ))}
                                        </div>
                                    ) : (
                                        <div className="text-[11px] text-slate-500 italic">
                                            No photo posts shared by this hotel owner yet.
                                        </div>
                                    )}
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-xs font-extrabold uppercase text-slate-700">
                                        <i className="fa-solid fa-camera-retro text-violet-600" /> Nearest Places from {selectedHotel.name}
                                    </span>
                                    <div className="flex items-center gap-1">
                                        <span className="text-[11px] text-slate-500 mr-1">Radius:</span>
                                        {[5, 10, 25].map((km) => (
                                            <button
                                                key={km}
                                                onClick={() => { setRadiusKm(km); exploreAroundHotel(selectedHotel, km); }}
                                                className={`px-2.5 py-0.5 rounded-full text-xs font-bold border cursor-pointer ${
                                                    radiusKm === km
                                                        ? 'bg-emerald-600 text-white border-emerald-700'
                                                        : 'bg-slate-100 text-slate-600 border-slate-300'
                                                }`}
                                            >
                                                {km} km
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {nearbyLoading ? (
                                    <div className="text-xs text-slate-500 py-2">
                                        <i className="fa-solid fa-spinner fa-spin text-blue-600 mr-1.5" />
                                        Finding nearest tourist destinations with photos...
                                    </div>
                                ) : (
                                    <div className="space-y-2">
                                        {nearbySpots.map((sp, idx) => {
                                            const estSecs = (sp.dist * 1.25) / ((activeVeh.speed * 1000) / 3600) + activeVeh.delay * 60;
                                            return (
                                                <div
                                                    key={idx}
                                                    className="flex items-center gap-2.5 p-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-blue-50/70 transition"
                                                >
                                                    <div className="w-16 h-14 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0 overflow-hidden relative">
                                                        <i className="fa-solid fa-landmark" />
                                                        {sp.photo && (
                                                            <img
                                                                src={sp.photo}
                                                                alt={sp.title}
                                                                onError={(e) => { e.currentTarget.style.display = 'none'; }}
                                                                className="absolute inset-0 w-full h-full object-cover"
                                                            />
                                                        )}
                                                    </div>
                                                    <div className="flex-1 min-w-0">
                                                        <div className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">{sp.title}</div>
                                                        <div className="text-[11px] font-bold text-emerald-700 flex items-center gap-2">
                                                            <span><i className="fa-solid fa-ruler" /> {fmtDist(sp.dist)} away</span>
                                                            <span className="text-blue-600"><i className={activeVeh.icon} /> {fmtTime(estSecs)}</span>
                                                        </div>
                                                        {sp.desc && <div className="text-[11px] text-slate-500 line-clamp-1">{sp.desc}</div>}
                                                    </div>
                                                    <button
                                                        onClick={() => routeHotelToSpot(selectedHotel, sp)}
                                                        className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shrink-0 cursor-pointer"
                                                    >
                                                        Route
                                                    </button>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* FLOATING GPS "ME" BUTTON */}
            <button
                onClick={goToMe}
                title="Find My Location"
                className="absolute right-3.5 bottom-20 z-[999] w-11 h-11 rounded-full bg-white text-blue-600 border border-slate-200 shadow-lg flex items-center justify-center text-lg hover:bg-blue-50 cursor-pointer"
            >
                <i className="fa-solid fa-location-crosshairs" />
            </button>

            {/* RESULT CARD (MINIMIZABLE) */}
            {cardVisible && (
                <div
                    className={`absolute bottom-3 left-1/2 -translate-x-1/2 z-[1000] w-[96%] max-w-[580px] bg-white/98 rounded-2xl shadow-2xl border border-slate-200 flex flex-col transition-all ${
                        cardMin ? 'px-4 py-2.5 cursor-pointer' : 'p-4 gap-3 max-h-[75dvh] overflow-y-auto'
                    }`}
                    onClick={() => { if (cardMin) setCardMin(false); }}
                >
                    <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                            <span className="text-xs font-extrabold uppercase text-slate-600 flex items-center gap-1.5 truncate">
                                <i className={activeVeh.icon} /> {activeVeh.name} Trip Details
                            </span>
                            {cardMin && (
                                <span className="text-xs font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-0.5 rounded-full">
                                    {metrics.time} · {metrics.dist}
                                </span>
                            )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                            <button
                                onClick={(e) => { e.stopPropagation(); setCardMin(!cardMin); }}
                                className="w-7 h-7 rounded-full bg-slate-100 hover:bg-blue-100 text-slate-600 hover:text-blue-700 flex items-center justify-center text-xs cursor-pointer"
                                title="Minimize / Expand"
                            >
                                <i className={`fa-solid ${cardMin ? 'fa-chevron-up' : 'fa-chevron-down'}`} />
                            </button>
                            <button
                                onClick={resetAll}
                                className="w-7 h-7 rounded-full bg-slate-100 hover:bg-red-100 text-slate-600 hover:text-red-600 flex items-center justify-center text-xs cursor-pointer"
                                title="Close route"
                            >
                                <i className="fa-solid fa-xmark" />
                            </button>
                        </div>
                    </div>

                    {!cardMin && (
                        <>
                            {placeHero && (
                                <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
                                    <div className="relative h-32 bg-slate-900">
                                        <img src={placeHero.photo} alt={placeHero.title} className="w-full h-full object-cover" />
                                        <div className="absolute bottom-2 left-2 bg-slate-950/80 text-white text-xs font-bold px-2.5 py-1 rounded-lg flex items-center gap-1.5">
                                            <i className="fa-solid fa-camera text-sky-400" /> {placeHero.title}
                                        </div>
                                    </div>
                                    {placeHero.desc && <div className="px-3 py-2 text-xs text-slate-600 line-clamp-2">{placeHero.desc}</div>}
                                </div>
                            )}

                            <div className="grid grid-cols-2 gap-2.5">
                                <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                                    <div className="text-[10px] font-bold uppercase text-slate-500">
                                        <i className="fa-solid fa-stopwatch" /> Travel Time
                                    </div>
                                    <div className="text-lg font-extrabold text-slate-900">{metrics.time}</div>
                                    <div className="text-xs font-semibold text-emerald-600">{metrics.eta}</div>
                                </div>
                                <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                                    <div className="text-[10px] font-bold uppercase text-slate-500">
                                        <i className="fa-solid fa-road" /> {metrics.distLabel}
                                    </div>
                                    <div className="text-lg font-extrabold text-slate-900">{metrics.dist}</div>
                                    <div className="text-xs font-semibold text-slate-500">{metrics.spd}</div>
                                </div>
                            </div>

                            {/* Turn-by-Turn Directions */}
                            <div className="bg-slate-50 border border-slate-200 rounded-xl overflow-hidden">
                                <button
                                    onClick={() => setDirOpen(!dirOpen)}
                                    className="w-full flex items-center justify-between px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                                >
                                    <span className="text-blue-600 flex items-center gap-2">
                                        <i className="fa-solid fa-list-ol" /> Turn-by-Turn Directions
                                        {activeVeh.type === 'road' && routeSteps.length > 0 && (
                                            <span className="text-slate-500 font-semibold">· {routeSteps.length} steps</span>
                                        )}
                                    </span>
                                    <i className={`fa-solid fa-chevron-down text-slate-400 transition-transform ${dirOpen ? 'rotate-180' : ''}`} />
                                </button>
                                {dirOpen && (
                                    <div className="max-h-44 overflow-y-auto border-t border-slate-200 divide-y divide-slate-100">
                                        {activeVeh.type !== 'road' || !routeSteps.length ? (
                                            <div className="p-3 text-xs text-slate-500 text-center">
                                                Direct route used for this vehicle mode.
                                            </div>
                                        ) : (
                                            routeSteps.map((st, idx) => (
                                                <div
                                                    key={idx}
                                                    className={`flex items-start gap-2.5 px-3 py-2 text-xs ${
                                                        idx === activeStepIdx
                                                            ? 'bg-blue-50 border-l-4 border-blue-600 text-blue-800'
                                                            : idx < activeStepIdx
                                                            ? 'opacity-45'
                                                            : ''
                                                    }`}
                                                >
                                                    <div
                                                        className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                                                            idx === activeStepIdx ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-700'
                                                        }`}
                                                    >
                                                        <i className={getStepIcon(st)} />
                                                    </div>
                                                    <div>
                                                        <div className="font-bold">{getStepText(st)}</div>
                                                        {st.distance > 0 && <div className="text-[11px] text-slate-500">{fmtDist(st.distance)}</div>}
                                                    </div>
                                                </div>
                                            ))
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* Live Simulation Bar */}
                            <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-1.5">
                                        <button
                                            onClick={() => {
                                                if (simState === 'running') pauseSim();
                                                else if (simState === 'done') { stopSim(); startSim(); }
                                                else startSim();
                                            }}
                                            className={`px-3 py-1.5 rounded-lg text-xs font-bold text-white cursor-pointer flex items-center gap-1.5 ${
                                                simState === 'running' ? 'bg-amber-500' : 'bg-emerald-600 hover:bg-emerald-700'
                                            }`}
                                        >
                                            <i className={`fa-solid ${simState === 'running' ? 'fa-pause' : simState === 'done' ? 'fa-rotate-right' : 'fa-play'}`} />
                                            {simState === 'running' ? 'Pause' : simState === 'paused' ? 'Resume' : simState === 'done' ? 'Restart' : 'Start Trip'}
                                        </button>
                                        <button
                                            onClick={stopSim}
                                            className="px-2.5 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold cursor-pointer"
                                        >
                                            <i className="fa-solid fa-rotate-left" />
                                        </button>
                                    </div>
                                    <div className="flex items-center gap-1">
                                        <span className="text-[11px] text-slate-500 font-semibold">Speed:</span>
                                        {[1, 3, 10].map((s) => (
                                            <button
                                                key={s}
                                                onClick={() => { setSimSpd(s); simSpdRef.current = s; }}
                                                className={`px-2 py-1 rounded text-xs font-bold cursor-pointer ${
                                                    simSpd === s ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-600'
                                                }`}
                                            >
                                                {s}x
                                            </button>
                                        ))}
                                    </div>
                                </div>
                                <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                                    <div
                                        className="h-full bg-gradient-to-r from-blue-600 to-emerald-500 transition-all duration-100"
                                        style={{ width: `${simPct}%` }}
                                    />
                                </div>
                                <div className="flex items-center gap-3 text-xs font-semibold text-slate-600">
                                    <span><i className="fa-solid fa-gauge-high" /> {simState === 'running' ? activeVeh.speed : 0} km/h</span>
                                    <span><i className="fa-solid fa-hourglass-half" /> {simLeft}</span>
                                    <span className="ml-auto">{simPct}%</span>
                                </div>
                            </div>
                        </>
                    )}
                </div>
            )}

            {/* PHOTO POST LIGHTBOX MODAL */}
            {lightboxPost && (
                <div
                    onClick={() => setLightboxPost(null)}
                    className="fixed inset-0 z-[2000] bg-slate-950/85 flex items-center justify-center p-4"
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className="max-w-lg w-full bg-white rounded-2xl overflow-hidden shadow-2xl border border-slate-200"
                    >
                        <div className="relative bg-slate-900 max-h-[65dvh] flex items-center justify-center overflow-hidden">
                            <img
                                src={lightboxPost.image_url}
                                alt={lightboxPost.title || lightboxPost.hotelName}
                                className="w-full max-h-[65dvh] object-contain"
                            />
                            <button
                                type="button"
                                onClick={() => setLightboxPost(null)}
                                className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-slate-950/75 hover:bg-red-600 text-white flex items-center justify-center text-sm cursor-pointer"
                            >
                                <i className="fa-solid fa-xmark" />
                            </button>
                        </div>
                        <div className="p-4 space-y-1">
                            <div className="text-[11px] font-bold uppercase text-blue-700">{lightboxPost.hotelName}</div>
                            <div className="text-base font-extrabold text-slate-900">
                                {lightboxPost.title || 'Hotel Photo Post'}
                            </div>
                            {lightboxPost.caption && (
                                <p className="text-xs text-slate-600 leading-relaxed">{lightboxPost.caption}</p>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* LEAFLET MAP CANVAS */}
            <div ref={mapElRef} className="h-full w-full" />
        </div>
    );
}
