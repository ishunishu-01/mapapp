import axios from 'axios';

const TOKEN_KEY = 'travelmap_admin_token';
const OWNER_TOKEN_KEY = 'travelmap_owner_token';
const VISITOR_TOKEN_KEY = 'travelmap_visitor_token';

export const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api';

function createClient(storageKey) {
    const client = axios.create({
        baseURL: API_BASE_URL,
        headers: {
            'Accept': 'application/json',
            'Content-Type': 'application/json',
        },
    });

    client.interceptors.request.use((config) => {
        if (storageKey) {
            const token = localStorage.getItem(storageKey);
            if (token) {
                config.headers.Authorization = `Bearer ${token}`;
            }
        }
        return config;
    });

    return client;
}

export const api = createClient(TOKEN_KEY);
export const ownerApi = createClient(OWNER_TOKEN_KEY);
export const visitorApi = createClient(VISITOR_TOKEN_KEY);

export function setAdminToken(token) {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
}

export function getAdminToken() {
    return localStorage.getItem(TOKEN_KEY);
}

export function setOwnerToken(token) {
    if (token) localStorage.setItem(OWNER_TOKEN_KEY, token);
    else localStorage.removeItem(OWNER_TOKEN_KEY);
}

export function getOwnerToken() {
    return localStorage.getItem(OWNER_TOKEN_KEY);
}

export function setVisitorToken(token) {
    if (token) localStorage.setItem(VISITOR_TOKEN_KEY, token);
    else localStorage.removeItem(VISITOR_TOKEN_KEY);
}

export function getVisitorToken() {
    return localStorage.getItem(VISITOR_TOKEN_KEY);
}

export const VEHICLES = {
    car:        { name: 'Car',        icon: 'fa-solid fa-car',             speed: 55,  delay: 0,  mult: 1,    type: 'road',   color: '#2563eb', w: 5, dash: null },
    van:        { name: 'Van',        icon: 'fa-solid fa-van-shuttle',     speed: 48,  delay: 0,  mult: 1,    type: 'road',   color: '#0284c7', w: 5, dash: null },
    bus:        { name: 'Bus',        icon: 'fa-solid fa-bus',             speed: 32,  delay: 5,  mult: 1,    type: 'road',   color: '#d97706', w: 5, dash: null },
    bicycle:    { name: 'Bicycle',    icon: 'fa-solid fa-bicycle',         speed: 16,  delay: 0,  mult: 1,    type: 'road',   color: '#059669', w: 4, dash: null },
    foot:       { name: 'Foot',       icon: 'fa-solid fa-person-walking',  speed: 4.8, delay: 0,  mult: 1,    type: 'road',   color: '#10b981', w: 4, dash: '6,8' },
    train:      { name: 'Train',      icon: 'fa-solid fa-train',           speed: 75,  delay: 10, mult: 1.15, type: 'rail',   color: '#dc2626', w: 5, dash: '12,6' },
    helicopter: { name: 'Helicopter', icon: 'fa-solid fa-helicopter',      speed: 220, delay: 6,  mult: 1,    type: 'flight', color: '#eab308', w: 4, dash: '8,6' },
    plane:      { name: 'Plane',      icon: 'fa-solid fa-plane-departure', speed: 800, delay: 30, mult: 1,    type: 'flight', color: '#8b5cf6', w: 4, dash: '10,6' },
};

export function fmtTime(secs) {
    const m = Math.round(secs / 60);
    if (m < 60) return `~${Math.max(1, m)} min`;
    const h = Math.floor(m / 60);
    const rm = m % 60;
    return rm ? `~${h}h ${rm}m` : `~${h}h`;
}

export function fmtDist(meters) {
    return meters >= 1000 ? `${(meters / 1000).toFixed(2)} km` : `${Math.round(meters)} m`;
}

export function calcBearing(la1, ln1, la2, ln2) {
    const R = Math.PI / 180;
    const y = Math.sin((ln2 - ln1) * R) * Math.cos(la2 * R);
    const x =
        Math.cos(la1 * R) * Math.sin(la2 * R) -
        Math.sin(la1 * R) * Math.cos(la2 * R) * Math.cos((ln2 - ln1) * R);
    return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

export function bezierArc(p1, p2, steps = 50) {
    const pts = [];
    const ml = (p1[0] + p2[0]) / 2;
    const mg = (p1[1] + p2[1]) / 2;
    const dl = p2[0] - p1[0];
    const dg = p2[1] - p1[1];
    const cl = ml - dg * 0.15;
    const cg = mg + dl * 0.15;
    for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        pts.push([
            (1 - t) * (1 - t) * p1[0] + 2 * (1 - t) * t * cl + t * t * p2[0],
            (1 - t) * (1 - t) * p1[1] + 2 * (1 - t) * t * cg + t * t * p2[1],
        ]);
    }
    return pts;
}
