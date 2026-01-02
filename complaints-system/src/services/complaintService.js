import { apiRequest } from '../api/client';

export const complaintService = {
  async getComplaints(params = {}) {
    const qs = new URLSearchParams();
    Object.keys(params).forEach(key => {
      if (params[key] !== undefined && params[key] !== null && params[key] !== '') {
        qs.set(key, params[key]);
      }
    });

    return apiRequest(`/api/complaints?${qs.toString()}`);
  },

  async createComplaint(formData) {
    return apiRequest('/api/complaints', {
      method: 'POST',
      body: formData
    });
  },

  async updateComplaint(id, data) {
    return apiRequest(`/api/complaints/${id}`, {
      method: 'PATCH',
      body: data
    });
  },

  async deleteComplaint(id) {
    return apiRequest(`/api/complaints/${id}`, {
      method: 'DELETE'
    });
  },

  async markAsSeen(id) {
    return apiRequest(`/api/complaints/${id}/seen`, {
      method: 'POST'
    });
  },

  async updateStatus(id, status) {
    return apiRequest(`/api/complaints/${id}/status`, {
      method: 'PATCH',
      body: { status }
    });
  },

  async addResponse(id, text) {
    return apiRequest(`/api/complaints/${id}/responses`, {
      method: 'POST',
      body: { text }
    });
  }
};
