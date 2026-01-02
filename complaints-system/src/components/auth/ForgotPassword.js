import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Mail, Lock, Eye, EyeOff, CheckCircle, Loader2 } from 'lucide-react';
import twcLogo from '../../assets/TWC.png.png';
import { authService } from '../../services/authService';

function ForgotPassword() {
  // Check if token is in URL (from email link)
  const urlParams = new URLSearchParams(window.location.search);
  const tokenFromUrl = urlParams.get('token');
  const emailFromUrl = urlParams.get('email');
  
  const [step, setStep] = useState(tokenFromUrl ? 2 : 1); // 1: email, 2: new password
  const [email, setEmail] = useState(emailFromUrl || '');
  const [token, setToken] = useState(tokenFromUrl || '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const navigate = useNavigate();
  
  // Verify token if coming from email
  useEffect(() => {
    if (tokenFromUrl) {
      verifyToken(tokenFromUrl);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tokenFromUrl]);
  
  const verifyToken = async (tokenToVerify) => {
    const userEmail = (emailFromUrl || email || '').trim();
    if (!userEmail) {
      setError('Email is required for password reset.');
      setStep(1);
      setToken('');
      return;
    }
    try {
      await authService.verifyResetToken(tokenToVerify, userEmail);
    } catch {
      setError('Invalid or expired reset token. Please request a new one.');
      setStep(1);
      setToken('');
    }
  };

  const handleEmailSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);

    try {
      // Validate email format
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        setError('Please enter a valid email address');
        setLoading(false);
        return;
      }
      
      await authService.forgotPassword(email);
      setMessage('If an account exists for this email, a reset link will be sent.');
    } catch (err) {
      setError(err?.data?.message || err?.message || 'Failed to process request. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordReset = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);

    try {
      if (!newPassword || !confirmPassword) {
        setError('Please fill in both password fields');
        setLoading(false);
        return;
      }

      if (newPassword.length < 8) {
        setError('Password must be at least 8 characters long');
        setLoading(false);
        return;
      }

      if (newPassword !== confirmPassword) {
        setError('Passwords do not match');
        setLoading(false);
        return;
      }

      // Validate password strength
      if (!/[a-zA-Z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
        setError('Password must contain at least one letter and one number');
        setLoading(false);
        return;
      }

      // Use token from state or URL
      const resetToken = token || urlParams.get('token');

      if (!resetToken) {
        setError('Reset token is missing. Please use the link from your email.');
        setLoading(false);
        return;
      }

      // Get email from state or URL params
      const userEmail = email || urlParams.get('email');
      
      if (!userEmail) {
        setError('Email is required for password reset.');
        setLoading(false);
        return;
      }

      await authService.resetPassword(resetToken, userEmail, newPassword);

      setMessage('Password reset successfully! Redirecting to login...');
      setTimeout(() => {
        navigate('/login');
      }, 2000);
    } catch (err) {
      setError(err?.data?.message || err?.message || 'Failed to reset password. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  if (step === 2) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">

        <div className="max-w-md w-full space-y-8">
          <div
            className="text-center"
            style={{ pointerEvents: 'none', userSelect: 'none', cursor: 'default' }}
          >
            <img src={twcLogo} alt="TWC Logo" className="mx-auto h-16 w-auto mb-4" />
            <h2 className="text-xl sm:text-2xl font-extrabold text-gray-900">
              Reset Password
            </h2>
            <p className="mt-2 text-center text-sm text-gray-600">
              Enter your new password
            </p>
          </div>

          <form className="mt-8 space-y-6" onSubmit={handlePasswordReset}>
            {error && (
              <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded">
                {error}
              </div>
            )}
            {message && (
              <div className="bg-green-100 border border-green-400 text-green-700 px-4 py-3 rounded">
                {message}
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label htmlFor="newPassword" className="block text-sm font-medium text-gray-700 items-center gap-2">
                  <Lock className="w-4 h-4" />
                  New Password
                </label>
                <div className="relative">
                  <input
                    id="newPassword"
                    name="newPassword"
                    type={showPassword ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="mt-1 appearance-none relative block w-full px-3 py-2 border border-gray-300 placeholder-gray-500 text-gray-900 rounded-md focus:outline-none focus:ring-2 focus:ring-[#6A715B] focus:border-[#6A715B] focus:z-10 sm:text-sm pr-10"
                    placeholder="Enter new password"
                  />
                  <button
                    type="button"
                    className="absolute inset-y-0 right-0 pr-3 flex items-center"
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

              <div>
                <label htmlFor="confirmPassword" className="block text-sm font-medium text-gray-700 items-center gap-2">
                  <Lock className="w-4 h-4" />
                  Confirm New Password
                </label>
                <div className="relative">
                  <input
                    id="confirmPassword"
                    name="confirmPassword"
                    type={showConfirmPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="mt-1 appearance-none relative block w-full px-3 py-2 border border-gray-300 placeholder-gray-500 text-gray-900 rounded-md focus:outline-none focus:ring-2 focus:ring-[#6A715B] focus:border-[#6A715B] focus:z-10 sm:text-sm pr-10"
                    placeholder="Confirm new password"
                  />
                  <button
                    type="button"
                    className="absolute inset-y-0 right-0 pr-3 flex items-center"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  >
                    {showConfirmPassword ? (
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
                className="group relative w-full flex justify-center items-center py-2 px-4 border border-transparent text-sm font-medium rounded-md text-white disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors"
                style={{backgroundColor: '#6A715B'}}
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Resetting...
                  </>
                ) : (
                <>
                  <CheckCircle className="w-4 h-4 mr-2" />
                    Reset Password
                </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">

      <div className="max-w-md w-full space-y-8">
        <div
          className="text-center"
          style={{ pointerEvents: 'none', userSelect: 'none', cursor: 'default' }}
        >
          <img src={twcLogo} alt="TWC Logo" className="mx-auto h-16 w-auto mb-4" />
          <h2 className="text-xl sm:text-2xl font-extrabold text-gray-900">
            Reset your password
          </h2>
        </div>
        
        <form className="mt-8 space-y-6" onSubmit={handleEmailSubmit}>
          {error && (
            <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded">
              {error}
            </div>
          )}
          {message && (
            <div className="bg-green-100 border border-green-400 text-green-700 px-4 py-3 rounded">
              {message}
            </div>
          )}
          
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-gray-700 items-center gap-2">
              <Mail className="w-4 h-4" />
              Email address
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 appearance-none relative block w-full px-3 py-2 border border-gray-300 placeholder-gray-500 text-gray-900 rounded-md focus:outline-none focus:ring-2 focus:border-2 focus:z-10 sm:text-sm"
              style={{focusRingColor: '#6A715B', focusBorderColor: '#6A715B'}}
              placeholder="Enter your email"
            />
          </div>

          <div>
            <button
              type="submit"
              disabled={loading}
              className="group relative w-full flex justify-center items-center py-2 px-4 border border-transparent text-sm font-medium rounded-md text-white disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors"
              style={{backgroundColor: '#6A715B'}}
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Please wait...
                </>
              ) : (
                'Continue'
              )}
            </button>
          </div>

          <div className="text-center">
            <Link to="/login" className="text-sm hover:opacity-80" style={{color: '#6A715B'}}>
              Back to login
            </Link>
          </div>
        </form>
      </div>
    </div>
  );
}

export default ForgotPassword;
