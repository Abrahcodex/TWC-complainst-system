import { apiRequest } from '../api/client';

export const announcementService = {
  async getAnnouncements() {
    return apiRequest('/api/announcements');
  },

  async createAnnouncement(formData) {
    return apiRequest('/api/announcements', {
      method: 'POST',
      body: formData
    });
  }
};
