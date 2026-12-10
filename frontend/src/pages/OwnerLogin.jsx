import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getOwnerToken, ownerApi, setOwnerToken } from '../lib/api';

export default function OwnerLogin() {
    const navigate = useNavigate();
    const [email, setEmail] = useState('owner@travelmap.lk');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (!getOwnerToken()) return;
        ownerApi.get('/auth/me')
            .then(({ data }) => {
                if (data.authenticated && data.user?.role === 'hotel_owner') {
                    navigate('/owner', { replace: true });
                } else {
                    setOwnerToken(null);
                }
            })
            .catch(() => setOwnerToken(null));
    }, [navigate]);

    async function handleSubmit(e) {
        e.preventDefault();
        setError('');
        setLoading(true);
        try {
            const { data } = await ownerApi.post('/owner/login', { email, password });
            if (data.ok && data.token) {
                setOwnerToken(data.token);
                navigate('/owner', { replace: true });
            }
        } catch (err) {
            setError(err.response?.data?.error || 'Sign in failed. Please check your Hotel Owner credentials.');
        } finally {
            setLoading(false);
        }
    }

    return (
        <div className="min-h-screen bg-gradient-to-br from-emerald-950 via-slate-900 to-teal-950 flex items-center justify-center p-4">
            <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-200">
                <div className="bg-emerald-900 px-6 py-6 text-white flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center text-xl shadow">
                        <i className="fa-solid fa-hotel" />
                    </div>
                    <div>
                        <h1 className="text-lg font-extrabold tracking-tight">Hotel Owner Portal</h1>
                        <p className="text-xs text-emerald-200">Manage Packages & Facilities for Your Hotel</p>
                    </div>
                </div>

                <form onSubmit={handleSubmit} className="p-6 space-y-4">
                    {error && (
                        <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-semibold px-3 py-2.5 rounded-xl flex items-center gap-2">
                            <i className="fa-solid fa-circle-exclamation" />
                            <span>{error}</span>
                        </div>
                    )}

                    <div>
                        <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Owner Email</label>
                        <input
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 outline-none text-sm"
                            placeholder="owner@travelmap.lk"
                        />
                    </div>

                    <div>
                        <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Password</label>
                        <input
                            type="password"
                            required
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 outline-none text-sm"
                            placeholder="Enter owner password"
                        />
                    </div>

                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-sm transition flex items-center justify-center gap-2 shadow-md cursor-pointer"
                    >
                        {loading ? <i className="fa-solid fa-spinner fa-spin" /> : <i className="fa-solid fa-key" />}
                        <span>{loading ? 'Signing in...' : 'Sign In as Hotel Owner'}</span>
                    </button>

                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                        <Link to="/" className="text-blue-600 hover:underline font-semibold flex items-center gap-1">
                            <i className="fa-solid fa-arrow-left" /> Public Map
                        </Link>
                        <Link to="/admin/login" className="text-slate-600 hover:underline font-semibold">
                            System Admin Login →
                        </Link>
                    </div>
                </form>
            </div>
        </div>
    );
}
