import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';

export default function AdminLogin() {
    const navigate = useNavigate();
    const [email, setEmail] = useState('admin@travelmap.lk');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        api.get('/api/auth/me')
            .then(({ data }) => {
                if (data.authenticated) navigate('/admin', { replace: true });
            })
            .catch(() => {});
    }, [navigate]);

    async function handleSubmit(e) {
        e.preventDefault();
        setError('');
        setLoading(true);
        try {
            const { data } = await api.post('/api/admin/login', { email, password });
            if (data.ok) {
                if (data.csrf_token) {
                    api.defaults.headers['X-CSRF-TOKEN'] = data.csrf_token;
                    document.querySelector('meta[name="csrf-token"]')?.setAttribute('content', data.csrf_token);
                }
                navigate('/admin', { replace: true });
            }
        } catch (err) {
            setError(err.response?.data?.error || 'Sign in failed. Please check credentials.');
        } finally {
            setLoading(false);
        }
    }

    return (
        <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center p-4">
            <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-200">
                <div className="bg-slate-900 px-6 py-6 text-white flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center text-xl shadow">
                        <i className="fa-solid fa-user-shield" />
                    </div>
                    <div>
                        <h1 className="text-lg font-extrabold tracking-tight">Admin Portal Login</h1>
                        <p className="text-xs text-slate-400">TravelMap Sri Lanka · Restricted Access</p>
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
                        <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Admin Email</label>
                        <input
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none text-sm"
                            placeholder="admin@travelmap.lk"
                        />
                    </div>

                    <div>
                        <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Password</label>
                        <input
                            type="password"
                            required
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none text-sm"
                            placeholder="Enter admin password"
                        />
                    </div>

                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold text-sm transition flex items-center justify-center gap-2 shadow-md cursor-pointer"
                    >
                        {loading ? <i className="fa-solid fa-spinner fa-spin" /> : <i className="fa-solid fa-right-to-bracket" />}
                        <span>{loading ? 'Signing in...' : 'Sign In to Dashboard'}</span>
                    </button>

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                        <Link to="/" className="text-blue-600 hover:underline font-semibold flex items-center gap-1">
                            <i className="fa-solid fa-arrow-left" /> Back to Public Website
                        </Link>
                        <span>MySQL: hotel_trvl</span>
                    </div>
                </form>
            </div>
        </div>
    );
}
