import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Mail, Lock, Building, LogIn, Loader2 } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import twcLogo from '../../assets/TWC.png.png';
import { authService } from '../../services/authService';

const MANAGEMENT_DEPARTMENTS = [
  'HR department',
  'Accounts department',
  'Procurement and Supply department',
  'Operational department',
  'Director 1',
  'Director 2',
  'Director 3',
  'Sales and Reservation department'
];

// Departments that have full access to all complaints (HR and all Directors)
const FULL_ACCESS_DEPARTMENTS = ['HR department', 'Director 1', 'Director 2', 'Director 3'];

function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    userType: 'staff',
    department: ''
  });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleUserTypeChange = (type) => {
    setFormData(prev => ({ ...prev, userType: type, department: '' }));
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    // Validate required fields
    if (!formData.email || !formData.password) {
      setError('Please fill in all required fields (Email and Password)');
      setLoading(false);
      return;
    }

    if (formData.userType === 'hr' && !formData.department) {
      setError('Please select a department');
      setLoading(false);
      return;
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(formData.email)) {
      setError('Please enter a valid email address');
      setLoading(false);
      return;
    }

    try {
      const email = formData.email.trim().toLowerCase();
      const data = await authService.login({
        email,
        password: formData.password,
        role: formData.userType === 'hr' ? 'hr' : 'staff',
        department: formData.userType === 'hr' ? formData.department : undefined
      });

      let user = data?.user;
      try {
        const me = await authService.getCurrentUser();
        if (me?.user) user = me.user;
      } catch {}
      if (!user) {
        setError('Login failed. Please try again.');
        setLoading(false);
        return;
      }

      const role = (user.role || '').toString().toLowerCase();
      login(user, role);

      if (role === 'hr') {
        const dept = user.department || 'HR department';
        if (FULL_ACCESS_DEPARTMENTS.includes(dept)) {
          navigate('/hr-dashboard');
        } else {
          navigate(`/department/${encodeURIComponent(dept)}`);
        }
      } else {
        navigate('/staff-dashboard');
      }
    } catch (err) {
      setError(err?.data?.message || err?.message || 'Login failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full space-y-8 no-text-cursor">
        <div
          className="text-center"
          style={{ pointerEvents: 'none', userSelect: 'none', cursor: 'default' }}
        >
          <img src={twcLogo} alt="TWC Logo" className="mx-auto h-28 w-auto mb-3" />
          <h2 className="mt-2 text-lg sm:text-xl font-extrabold text-gray-900">Sign in to your account</h2>
        </div>

        <div className="flex justify-center">
          <div className="flex bg-gray-100 rounded-lg p-1 w-full max-w-md">
            <button
              type="button"
              onClick={() => handleUserTypeChange('staff')}
              className={`flex-1 px-4 py-2.5 rounded-md text-xs sm:text-sm font-medium transition-all duration-200 cursor-pointer text-center ${
                formData.userType === 'staff'
                  ? 'bg-white text-gray-900 shadow-sm font-semibold'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              Lodge Manager
            </button>
            <button
              type="button"
              onClick={() => handleUserTypeChange('hr')}
              className={`flex-1 px-4 py-2.5 rounded-md text-xs sm:text-sm font-medium transition-all duration-200 cursor-pointer text-center ${
                formData.userType === 'hr'
                  ? 'bg-white text-gray-900 shadow-sm font-semibold'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              Management (HQ)
            </button>
          </div>
        </div>

        <form className="mt-8 space-y-6" onSubmit={handleSubmit}>
          {error && (
            <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded">
              {error}
            </div>
          )}


          <div className="space-y-4">
            {formData.userType === 'hr' && (
              <div>
                <label htmlFor="department" className="flex items-center gap-2 text-xs sm:text-sm font-medium text-gray-700 mb-1">
                  <Building className="w-4 h-4" />
                  Department <span className="text-red-500">*</span>
                </label>
                <select
                  id="department"
                  name="department"
                  value={formData.department}
                  onChange={handleChange}
                  className="mt-1 block w-full pl-3 pr-10 py-2 text-base border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#6A715B] focus:border-[#6A715B] sm:text-sm cursor-pointer"
                >
                  <option value="">Select Department</option>
                  {MANAGEMENT_DEPARTMENTS.map(dep => (
                    <option key={dep} value={dep}>{dep}</option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label htmlFor="email" className="flex items-center gap-2 text-xs sm:text-sm font-medium text-gray-700 mb-1">
                <Mail className="w-4 h-4" />
                Email address <span className="text-red-500">*</span>
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                value={formData.email}
                onChange={handleChange}
                className="mt-1 appearance-none relative block w-full px-3 py-2 border border-gray-300 placeholder-gray-500 text-gray-900 rounded-md focus:outline-none focus:ring-2 focus:ring-[#6A715B] focus:border-[#6A715B] focus:z-10 sm:text-sm"
                placeholder="Enter your email"
              />
            </div>

            <div>
              <label htmlFor="password" className="flex items-center gap-2 text-xs sm:text-sm font-medium text-gray-700 mb-1">
                <Lock className="w-4 h-4" />
                Password <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={formData.password}
                  onChange={handleChange}
                  className="mt-1 appearance-none relative block w-full px-3 py-2 border border-gray-300 placeholder-gray-500 text-gray-900 rounded-md focus:outline-none focus:ring-2 focus:ring-[#6A715B] focus:border-[#6A715B] focus:z-10 sm:text-sm pr-10"
                  placeholder="Enter your password"
                />
                <button
                  type="button"
                  className="absolute inset-y-0 right-0 pr-3 flex items-center cursor-pointer"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? (
                    <EyeOff className="h-5 w-5 text-gray-400" />
                  ) : (
                    <Eye className="h-5 w-5 text-gray-400" />
                  )}
                </button>
              </div>
            </div>
          </div>

          <div>
            <button
              type="submit"
              disabled={loading}
              className="group relative w-full flex justify-center items-center py-2 px-4 border border-transparent text-xs sm:text-sm font-medium rounded-md text-white disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors"
              style={{backgroundColor: '#6A715B'}}
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Signing In...
                </>
              ) : (
              <>
                <LogIn className="w-4 h-4 mr-2" />
                  Sign In
              </>
              )}
            </button>
          </div>
        </form>


        <div className="mt-6 text-center">
          <p className="text-sm text-gray-600">
            Don't have an account?{' '}
            <Link to="/signup" className="font-medium hover:opacity-80" style={{color: '#6A715B'}}>
              Sign up here
            </Link>
          </p>
          <p className="mt-2 text-sm text-gray-600">
            <Link to="/forgot-password" className="font-medium hover:opacity-80" style={{color: '#6A715B'}}>
              Forgot your password?
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export default Login;
