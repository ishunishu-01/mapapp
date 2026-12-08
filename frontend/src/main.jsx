import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import './index.css';
import PublicMap from './pages/PublicMap';
import AdminLogin from './pages/AdminLogin';
import AdminDashboard from './pages/AdminDashboard';
import OwnerLogin from './pages/OwnerLogin';
import OwnerDashboard from './pages/OwnerDashboard';
import VisitorAuth from './pages/VisitorAuth';

function App() {
    return (
        <BrowserRouter>
            <Routes>
                <Route path="/" element={<PublicMap />} />
                <Route path="/login" element={<VisitorAuth />} />
                <Route path="/admin/login" element={<AdminLogin />} />
                <Route path="/admin" element={<AdminDashboard />} />
                <Route path="/owner/login" element={<OwnerLogin />} />
                <Route path="/owner" element={<OwnerDashboard />} />
                <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
        </BrowserRouter>
    );
}

createRoot(document.getElementById('root')).render(<App />);
