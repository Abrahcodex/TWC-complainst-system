import { apiRequest } from '../api/client';

export const authService = {
  async login(credentials) {
    return apiRequest('/api/auth/login', {
      method: 'POST',
      body: credentials
    });
  },

  async signup(data) {
    return apiRequest('/api/auth/signup', {
      method: 'POST',
      body: data
    });
  },

  async logout() {
    return apiRequest('/api/auth/logout', { method: 'POST' });
  },

  async getCurrentUser() {
    return apiRequest('/api/auth/me');
  },

  async forgotPassword(email) {
    return apiRequest('/api/auth/forgot-password', {
      method: 'POST',
      body: { email }
    });
  },

  async verifyResetToken(token, email) {
    return apiRequest('/api/auth/verify-reset-token', {
      method: 'POST',
      body: { token, email }
    });
  },

  async resetPassword(token, email, newPassword) {
    return apiRequest('/api/auth/reset-password', {
      method: 'POST',
      body: { token, email, newPassword }
    });
  },

  async getTakenLodges(company) {
    return apiRequest(`/api/auth/taken-lodges?company=${encodeURIComponent(company)}`);
  }
};
