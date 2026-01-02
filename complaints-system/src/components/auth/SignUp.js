import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, User, Mail, Building, MapPin, Lock, Loader2 } from 'lucide-react';
import twcLogo from '../../assets/TWC.png.png';
import { sanitizeInput } from '../../utils/security';
import { authService } from '../../services/authService';
import { LODGE_DATA, FULL_ACCESS_DEPARTMENTS, MANAGEMENT_DEPARTMENTS } from '../../utils/constants';

function SignUp() {
  const { login } = useAuth();
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    company: '',
    lodge: '',
    password: '',
    confirmPassword: '',
    department: ''
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingTakenLodges, setLoadingTakenLodges] = useState(false);
  const [takenLodges, setTakenLodges] = useState([]);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [userType, setUserType] = useState('staff'); // 'staff' or 'hr'
  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;

    async function loadTaken() {
      if (userType !== 'staff' || !formData.company) {
        setTakenLodges([]);
        setLoadingTakenLodges(false);
        return;
      }

      setLoadingTakenLodges(true);
      try {
        const data = await authService.getTakenLodges(formData.company);
        const items = Array.isArray(data?.items) ? data.items : [];
        if (cancelled) return;
        setTakenLodges(items);
        setFormData(prev => (items.includes(prev.lodge) ? { ...prev, lodge: '' } : prev));
      } catch {
        if (cancelled) return;
        setTakenLodges([]);
      } finally {
        if (cancelled) return;
        setLoadingTakenLodges(false);
      }
    }

    loadTaken();
    return () => {
      cancelled = true;
    };
  }, [userType, formData.company]);

  const availableLodges = useMemo(() => {
    if (!formData.company) return [];
    const all = [...(LODGE_DATA[formData.company]?.lodges || []), ...(LODGE_DATA[formData.company]?.camps || [])];
    if (!takenLodges.length) return all;
    const taken = new Set(takenLodges);
    return all.filter((name) => !taken.has(name));
  }, [formData.company, takenLodges]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));

    // Reset lodge when company changes
    if (name === 'company') {
      setFormData(prev => ({ ...prev, lodge: '' }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    // Validate required fields
    if (!formData.name || !formData.email || !formData.password || !formData.confirmPassword) {
      setError('Please fill in all required fields (Name, Email, Password, and Confirm Password)');
      setLoading(false);
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      setError('Passwords do not match');
      setLoading(false);
      return;
    }

    if (formData.password.length < 8) {
      setError('Password must be at least 8 characters long');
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

    if (userType === 'staff') {
      if (!formData.company || !formData.lodge) {
        setError('Please select both Company and Lodge/Camp');
        setLoading(false);
        return;
      }
    }

    if (userType === 'hr') {
      if (!formData.department) {
        setError('Please select a department');
        setLoading(false);
        return;
      }
    }

    // Sanitize inputs
    const sanitizedName = sanitizeInput(formData.name.trim());
    const sanitizedEmail = sanitizeInput(formData.email.trim().toLowerCase());

    try {
      const payload =
        userType === 'hr'
          ? {
              name: sanitizedName,
              email: sanitizedEmail,
              password: formData.password,
              role: 'hr',
              department: formData.department
            }
          : {
              name: sanitizedName,
              email: sanitizedEmail,
              password: formData.password,
              role: 'staff',
              company: formData.company,
              lodge: formData.lodge
            };

      const data = await authService.signup(payload);
      let user = data?.user;
      try {
        const me = await authService.getCurrentUser();
        if (me?.user) user = me.user;
      } catch {}
      if (!user) {
        setError('Failed to create account. Please try again.');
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
      setError(err?.data?.message || err?.message || 'Failed to create account. Please try again.');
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
          <img src={twcLogo} alt="TWC Logo" className="mx-auto h-28 w-auto mb-4" />
          <h2 className="mt-2 text-lg sm:text-xl font-extrabold text-gray-900">
            Create a new account here
          </h2>
        </div>
        
        {/* User Type Selection */}
        <div className="flex justify-center">
          <div className="flex bg-gray-100 rounded-lg p-1 w-full max-w-md">
            <button
              type="button"
              onClick={() => setUserType('staff')}
              className={`flex-1 px-4 py-2.5 rounded-md text-xs sm:text-sm font-medium transition-all duration-200 cursor-pointer text-center ${
                userType === 'staff'
                  ? 'bg-white text-gray-900 shadow-sm font-semibold'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              Lodge Manager
            </button>
            <button
              type="button"
              onClick={() => setUserType('hr')}
              className={`flex-1 px-4 py-2.5 rounded-md text-xs sm:text-sm font-medium transition-all duration-200 cursor-pointer text-center ${
                userType === 'hr'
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
              <div className="font-semibold mb-1">⚠️ Registration Failed</div>
              <div>{error}</div>
              {error.includes('already registered') && error.includes('lodge') && (
                <div className="mt-2 text-sm">
                  <Link to="/login" className="underline font-medium">Go to Login Page →</Link>
                </div>
              )}
            </div>
          )}
          
          <div>
            <label htmlFor="name" className="flex items-center gap-2 text-xs sm:text-sm font-medium text-gray-700 mb-1">
              <User className="w-4 h-4" />
              Manager Name <span className="text-red-500">*</span>
            </label>
            <input
              id="name"
              name="name"
              type="text"
              value={formData.name}
              onChange={handleChange}
              maxLength={100}
              className="mt-1 appearance-none relative block w-full px-3 py-2 border border-gray-300 placeholder-gray-500 text-gray-900 rounded-md focus:outline-none focus:ring-2 focus:ring-[#6A715B] focus:border-[#6A715B] focus:z-10 sm:text-sm"
              placeholder="Enter manager's full name"
            />
          </div>
            
          <div>
            <label htmlFor="email" className="flex items-center gap-2 text-xs sm:text-sm font-medium text-gray-700 mb-1">
              <Mail className="w-4 h-4" />
              Email address <span className="text-red-500">*</span>
            </label>
            <input
              id="email"
              name="email"
              type="email"
              value={formData.email}
              onChange={handleChange}
              maxLength={255}
              className="mt-1 appearance-none relative block w-full px-3 py-2 border border-gray-300 placeholder-gray-500 text-gray-900 rounded-md focus:outline-none focus:ring-2 focus:ring-[#6A715B] focus:border-[#6A715B] focus:z-10 sm:text-sm"
              placeholder="Enter your email"
            />
          </div>
            
          {userType === 'staff' && (
            <>
              <div>
                <label htmlFor="company" className="flex items-center gap-2 text-sm font-medium text-gray-700 mb-1">
                  <Building className="w-4 h-4" />
                  Company <span className="text-red-500">*</span>
                </label>
                <select
                  id="company"
                  name="company"
                  value={formData.company}
                  onChange={handleChange}
                  className="mt-1 block w-full pl-3 pr-10 py-2 text-base border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#6A715B] focus:border-[#6A715B] sm:text-sm cursor-pointer"
                >
                  <option value="">Select Company</option>
                  <option value="Tanganyika Wilderness Camps Ltd">Tanganyika Wilderness Camps Ltd</option>
                  <option value="Maramboi Investment Ltd">Maramboi Investment Ltd</option>
                </select>
              </div>

              <div>
                <label htmlFor="lodge" className="flex items-center gap-2 text-sm font-medium text-gray-700 mb-1">
                  <MapPin className="w-4 h-4" />
                  Lodge/Camp <span className="text-red-500">*</span>
                </label>
                <select
                  id="lodge"
                  name="lodge"
                  value={formData.lodge}
                  onChange={handleChange}
                  disabled={!formData.company}
                  className="mt-1 block w-full pl-3 pr-10 py-2 text-base border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#6A715B] focus:border-[#6A715B] sm:text-sm disabled:bg-gray-100 disabled:cursor-not-allowed cursor-pointer"
                >
                  <option value="">Select Lodge/Camp</option>
                  {formData.company && (
                    availableLodges.length ? (
                      availableLodges.map(name => (
                        <option key={name} value={name}>{name}</option>
                      ))
                    ) : (
                      <option key="none" value="" disabled>
                        {loadingTakenLodges ? 'Loading available lodges/camps…' : 'No available lodges/camps'}
                      </option>
                    )
                  )}
                </select>
                <p className="mt-1 text-xs text-gray-500">
                  ⓘ Each lodge can only have one account. If your lodge is already registered, please use the login page.
                </p>
              </div>
            </>
          )}
            
          {userType === 'hr' && (
            <>
              <div>
                <label htmlFor="department" className="flex items-center gap-2 text-sm font-medium text-gray-700 mb-1">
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
            </>
          )}
            
          <div className="relative">
            <label htmlFor="password" className="flex items-center gap-2 text-xs sm:text-sm font-medium text-gray-700 mb-1">
              <Lock className="w-4 h-4" />
              Password <span className="text-red-500">*</span>
            </label>
            <input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              value={formData.password}
              onChange={handleChange}
              className="mt-1 appearance-none relative block w-full px-3 py-2 border border-gray-300 placeholder-gray-500 text-gray-900 rounded-md focus:outline-none focus:ring-2 focus:ring-[#6A715B] focus:border-[#6A715B] focus:z-10 sm:text-sm pr-10"
              placeholder="Enter your password"
            />
            <button
              type="button"
              className="absolute inset-y-0 right-0 pr-3 flex items-center cursor-pointer"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? (
                <EyeOff className="h-5 w-5 text-gray-400" />
              ) : (
                <Eye className="h-5 w-5 text-gray-400" />
              )}
            </button>
          </div>
          
          <div className="relative">
            <label htmlFor="confirmPassword" className="flex items-center gap-2 text-xs sm:text-sm font-medium text-gray-700 mb-1">
              <Lock className="w-4 h-4" />
              Confirm Password <span className="text-red-500">*</span>
            </label>
            <input
              id="confirmPassword"
              name="confirmPassword"
              type={showConfirmPassword ? "text" : "password"}
              autoComplete="new-password"
              value={formData.confirmPassword}
              onChange={handleChange}
              className="mt-1 appearance-none relative block w-full px-3 py-2 border border-gray-300 placeholder-gray-500 text-gray-900 rounded-md focus:outline-none focus:ring-2 focus:ring-[#6A715B] focus:border-[#6A715B] focus:z-10 sm:text-sm pr-10"
              placeholder="Confirm your password"
            />
            <button
              type="button"
              className="absolute inset-y-0 right-0 pr-3 flex items-center cursor-pointer"
              onClick={() => setShowConfirmPassword(!showConfirmPassword)}
              aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
            >
              {showConfirmPassword ? (
                <EyeOff className="h-5 w-5 text-gray-400" />
              ) : (
                <Eye className="h-5 w-5 text-gray-400" />
              )}
            </button>
          </div>

          <div>
            <button
              type="submit"
              disabled={loading}
              className="group relative w-full flex justify-center items-center py-2 px-4 border border-transparent text-xs sm:text-sm font-medium rounded-md text-white bg-[#6A715B] hover:bg-[#5a604d] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Creating Account...
                </>
              ) : (
                userType === 'hr' ? 'Create Management Account' : 'Create Manager Account'
              )}
            </button>
          </div>
        </form>

        <p className="text-center text-sm text-gray-600">
          Already have an account?{' '}
          <Link to="/login" className="font-medium hover:underline" style={{ color: '#6A715B' }}>
            Sign in here
          </Link>
        </p>
      </div>
    </div>
  );
}

export default SignUp;
