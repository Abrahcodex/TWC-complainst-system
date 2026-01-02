import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Plus, FileText, Calendar, MessageSquare, LogOut, Building, Megaphone, Loader2, Printer, File, FileType, Download } from 'lucide-react';
import WelcomeBanner from '../common/WelcomeBanner';
import { sanitizeInput, isValidFileType, isValidFileSize } from '../../utils/security';
import { complaintService } from '../../services/complaintService';
import { announcementService } from '../../services/announcementService';
import { MANAGEMENT_DEPARTMENTS } from '../../utils/constants';

  function LodgeDashboard() {
  const { currentUser, logout } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('submit');
  // Live clock for tabs header
  const [currentTime, setCurrentTime] = useState(new Date());
  useEffect(() => {
    const id = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  const [complaints, setComplaints] = useState([]);
  const [formData, setFormData] = useState({
    title: '',
    date: '',
    description: '',
    targetDepartment: ''
  });
  const [loading, setLoading] = useState(false);
    const [loadingComplaints, setLoadingComplaints] = useState(false);
    // Pagination for View Complaints
    const [page, setPage] = useState(1);
    const pageSize = 10;
    // Pagination for Announcements
    const [announcePage, setAnnouncePage] = useState(1);
  
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [viewMode, setViewMode] = useState(false);
  const [search, setSearch] = useState('');
  const [attachments, setAttachments] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [showResponsesModal, setShowResponsesModal] = useState(false);
  const [selectedComplaint, setSelectedComplaint] = useState(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editComplaintId, setEditComplaintId] = useState(null);
  const [editForm, setEditForm] = useState({ title: '', date: '', description: '', targetDepartment: '' });
  const [showAttachmentModal, setShowAttachmentModal] = useState(false);
  const [activeAttachmentIndex, setActiveAttachmentIndex] = useState(0);
  const [attachmentZoom] = useState(1);
  const [attachmentRotation] = useState(0);
  // Responses helpers: track and show new department responses
  const getResponses = useCallback((complaint) => {
    const responsesObj = complaint?.responses || {};
    let allResponses = Object.values(responsesObj);
    
    // Include old format (hrResponse) if it exists and not already in responses
    if (complaint.hrResponse && !responsesObj['HR department']) {
      allResponses.push({
        text: complaint.hrResponse,
        department: 'HR department',
        respondedAt: complaint.hrRespondedAt || new Date().toISOString()
      });
    }
    
    return allResponses.sort((a, b) => new Date(b.respondedAt) - new Date(a.respondedAt));
  }, []);

  const getUnseenCount = useCallback((complaint) => {
    const lastSeen = complaint?.lodgeSeenAt ? new Date(complaint.lodgeSeenAt).getTime() : 0;
    return getResponses(complaint).filter(r => new Date(r.respondedAt).getTime() > lastSeen).length;
  }, [getResponses]);

  // Mark a single complaint's responses as seen when user views them
  const markComplaintSeen = useCallback((complaintId) => {
    const nowIso = new Date().toISOString();
    complaintService.markAsSeen(complaintId)
      .then((data) => {
        const seenAt = data?.lodgeSeenAt || nowIso;
        setComplaints((prev) => prev.map((c) => (c.id === complaintId ? { ...c, lodgeSeenAt: seenAt } : c)));
      })
      .catch(() => {
        setComplaints((prev) => prev.map((c) => (c.id === complaintId ? { ...c, lodgeSeenAt: nowIso } : c)));
      });
  }, []);

  const openResponsesModal = useCallback((complaint) => {
    if (!complaint) return;
    setSelectedComplaint(complaint);
    setShowResponsesModal(true);
    if (complaint.id) {
      markComplaintSeen(complaint.id);
    }
  }, [markComplaintSeen]);

  // Aggregate unseen responses across all complaints for tab badge
  const totalUnseenResponses = useMemo(() => {
    try {
      return (complaints || []).reduce((sum, c) => sum + getUnseenCount(c), 0);
    } catch {
      return 0;
    }
  }, [complaints, getUnseenCount]);

  // Announcements helpers: compute unseen announcements and mark on tab open
  const loadAnnouncements = useCallback(() => {
    announcementService.getAnnouncements()
      .then((data) => {
        setAnnouncements(Array.isArray(data?.items) ? data.items : []);
      })
      .catch(() => setAnnouncements([]));
  }, []);

  const [annSeenAtMs, setAnnSeenAtMs] = useState(0);

  const totalUnseenAnnouncements = useMemo(() => {
    const lastSeen = annSeenAtMs;
    return (announcements || []).filter(a => {
      const createdMs = a.date ? new Date(a.date).getTime() : (a.createdAt ? new Date(a.createdAt).getTime() : 0);
      return createdMs > lastSeen;
    }).length;
  }, [announcements, annSeenAtMs]);

  useEffect(() => {
    if (activeTab !== 'announcements') return;
    setAnnSeenAtMs(Date.now());
  }, [activeTab]);

  const loadComplaints = useCallback(() => {
    setLoadingComplaints(true);
    // Fetch up to 1000 complaints to ensure full history is visible
    complaintService.getComplaints({ page: 1, pageSize: 1000 })
      .then((data) => {
        const items = Array.isArray(data?.items) ? data.items : [];
        setComplaints(items);
      })
      .catch(() => setComplaints([]))
      .finally(() => setLoadingComplaints(false));
  }, []);

  

  useEffect(() => {
    loadComplaints();
    loadAnnouncements();
    if (currentUser?.lodge) {
      setFormData(prev => ({ ...prev, lodge: currentUser.lodge }));
    }
  }, [loadComplaints, loadAnnouncements, currentUser?.lodge]);
  
  // Polling for real-time updates (every 30 seconds)
  useEffect(() => {
    if (activeTab === 'view') {
      loadComplaints();
      const interval = setInterval(() => {
        loadComplaints();
      }, 30000); // 30 seconds
      return () => clearInterval(interval);
    }
  }, [activeTab, loadComplaints]);

  useEffect(() => {
    setPage(1);
  }, [search]);

  const filteredComplaints = useMemo(() => {
    const q = (search || '').toLowerCase();
    const list = Array.isArray(complaints) ? complaints : [];
    if (!q) return list;
    return list.filter((c) => {
      const fields = [c.title, c.description, c.status, c.company, c.lodge, c.targetDepartment];
      return fields
        .filter(Boolean)
        .map((v) => String(v).toLowerCase())
        .join(' ')
        .includes(q);
    });
  }, [complaints, search]);

  const totalFiltered = filteredComplaints.length;
  const totalPagesFiltered = Math.max(1, Math.ceil(totalFiltered / pageSize));
  const currentPage = Math.min(Math.max(1, page), totalPagesFiltered);

  useEffect(() => {
    if (page !== currentPage) setPage(currentPage);
  }, [page, currentPage]);

  const pagedComplaints = useMemo(() => {
    const startIdx = (currentPage - 1) * pageSize;
    return filteredComplaints.slice(startIdx, startIdx + pageSize);
  }, [filteredComplaints, currentPage]);

  const showingStart = totalFiltered === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const showingEnd = totalFiltered === 0 ? 0 : Math.min(currentPage * pageSize, totalFiltered);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData({
      ...formData,
      [name]: value
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);

    // Validate required fields
    if (!formData.title || !formData.date || !formData.description || !formData.targetDepartment) {
      setError('Please fill in all required fields (Title, Date, Description, and Target Department)');
      setLoading(false);
      return;
    }

    // Validate title length
    const titleTrimmed = formData.title.trim();
    if (titleTrimmed.length < 5) {
      setError('Title must be at least 5 characters long');
      setLoading(false);
      return;
    }
    if (titleTrimmed.length > 200) {
      setError('Title must not exceed 200 characters');
      setLoading(false);
      return;
    }

    // Validate description length
    const descTrimmed = formData.description.trim();
    if (descTrimmed.length < 10) {
      setError('Description must be at least 10 characters long');
      setLoading(false);
      return;
    }
    if (descTrimmed.length > 5000) {
      setError('Description must not exceed 5000 characters');
      setLoading(false);
      return;
    }

    // Validate date (cannot be in the future)
    const selectedDate = new Date(formData.date);
    const today = new Date();
    today.setHours(23, 59, 59, 999);
    if (selectedDate > today) {
      setError('Complaint date cannot be in the future');
      setLoading(false);
      return;
    }

    try {
      const isDuplicate = (complaints || []).some(
        (c) =>
          (c.title || '').trim().toLowerCase() === titleTrimmed.toLowerCase() &&
          c.lodge === currentUser?.lodge &&
          c.company === currentUser?.company &&
          c.date === formData.date
      );

      if (isDuplicate) {
        setError('A complaint with the same title, lodge, and date already exists');
        setLoading(false);
        return;
      }

      const sanitizedTitle = sanitizeInput(titleTrimmed);
      const sanitizedDescription = sanitizeInput(descTrimmed);

      const fd = new FormData();
      fd.append('title', sanitizedTitle);
      fd.append('description', sanitizedDescription);
      fd.append('date', formData.date);
      fd.append('targetDepartment', formData.targetDepartment);

      (attachments || []).forEach((a) => {
        if (a?.file) fd.append('files', a.file, a.name || a.file.name);
      });

      const targetDept = formData.targetDepartment;
      await complaintService.createComplaint(fd);

      setFormData({ title: '', date: '', description: '', targetDepartment: '' });
      setAttachments([]);
      setMessage(`Complaint submitted successfully to ${targetDept}!`);
      setTimeout(() => setMessage(''), 3000);
      loadComplaints();
    } catch (err) {
      setError(err?.data?.message || err?.message || 'Failed to submit complaint. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const handlePrint = (complaint) => {
    if (!complaint) return;
    const printWin = window.open('', '_blank');
    if (!printWin) return;
    const html = `<!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Complaint - ${complaint.title || ''}</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 24px; color: #111827; }
            h1 { font-size: 20px; margin: 0 0 16px; }
            .row { margin: 6px 0; }
            .label { font-weight: 600; width: 160px; display: inline-block; }
            .value { display: inline-block; }
            .section { margin-top: 16px; }
            .muted { color: #6B7280; }
            .badge { display:inline-block; padding: 2px 8px; border-radius: 9999px; background: #E5E7EB; }
            ul { margin: 6px 0 0 18px; }
          </style>
        </head>
        <body>
          <h1>Complaint Details</h1>
          <div class="row"><span class="label">Title:</span><span class="value">${complaint.title || '-'}</span></div>
          <div class="row"><span class="label">Date:</span><span class="value">${complaint.date ? new Date(complaint.date).toLocaleDateString() : '-'}</span></div>
          <div class="row"><span class="label">Company:</span><span class="value">${complaint.company || '-'}</span></div>
          <div class="row"><span class="label">Lodge/Camp:</span><span class="value">${complaint.lodge || '-'}</span></div>
          <div class="row"><span class="label">Staff Name:</span><span class="value">${complaint.staffName || '-'}</span></div>
          <div class="row"><span class="label">Target Department:</span><span class="value">${complaint.targetDepartment || '-'}</span></div>
          <div class="row"><span class="label">Status:</span><span class="value"><span class="badge">${complaint.status || '-'}</span></span></div>
          <div class="section"><div class="label">Description:</div><div class="value">${(complaint.description || '').replace(/</g,'&lt;')}</div></div>
          ${Array.isArray(complaint.attachments) && complaint.attachments.length ? `
            <div class="section">
              <div class="label">Attachments:</div>
              <div class="value">
                <ul>
                  ${complaint.attachments.map((a, i) => `<li>${a.name || 'attachment ' + (i+1)}</li>`).join('')}
                </ul>
              </div>
            </div>
          ` : ''}
          <script>window.onload = () => { window.print(); setTimeout(() => window.close(), 250); };</script>
        </body>
      </html>`;
    printWin.document.open();
    printWin.document.write(html);
    printWin.document.close();
  };

  const handlePrintAttachment = (attachment, complaint) => {
    if (!attachment || !complaint) return;
    const isImage = attachment.type?.startsWith('image/');
    const isPDF = attachment.type === 'application/pdf';
    let content = '';
    const src = attachment.url;
    if (!src) return;
    if (isImage) {
      content = `<img src="${src}" style="max-width:100%;height:auto;" />`;
    } else if (isPDF) {
      content = `<iframe src="${src}" style="width:100%;height:100vh;border:0"></iframe>`;
    } else {
      const t = attachment.type || 'application/octet-stream';
      content = `<embed src="${src}" type="${t}" style="width:100%;height:100vh;border:0" />`;
    }

    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Print Attachment - ${attachment.name}</title>
          <style>
            body { margin: 0; }
            @media print { body { margin: 0; } }
          </style>
        </head>
        <body>
          ${content}
        </body>
      </html>
    `;

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);
    const doc = iframe.contentWindow.document;
    doc.open();
    doc.write(html);
    doc.close();
    iframe.contentWindow.focus();
    iframe.contentWindow.print();
    setTimeout(() => { document.body.removeChild(iframe); }, 500);
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'Pending':
        return 'bg-yellow-100 text-yellow-800';
      case 'In Progress':
        return 'bg-blue-100 text-blue-800';
      case 'Solved':
        return 'bg-green-100 text-green-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const canEditComplaint = useCallback(() => {
    return false;
  }, []);

  // eslint-disable-next-line no-unused-vars
  const openEditModal = useCallback((complaint) => {
    if (!canEditComplaint(complaint)) return;
    setEditComplaintId(complaint.id);
    setEditForm({
      title: complaint.title || '',
      date: complaint.date || '',
      description: complaint.description || '',
      targetDepartment: complaint.targetDepartment || ''
    });
    setShowEditModal(true);
  }, [canEditComplaint]);

  const handleEditSave = async () => {
    if (!editComplaintId) return;
    setError('');
    setMessage('');

    const titleTrimmed = (editForm.title || '').trim();
    const descTrimmed = (editForm.description || '').trim();
    const deptTrimmed = (editForm.targetDepartment || '').trim();
    const dateValue = (editForm.date || '').trim();

    if (!titleTrimmed || !descTrimmed || !deptTrimmed || !dateValue) {
      setError('Please fill in all required fields (Title, Date, Description, and Target Department)');
      setTimeout(() => setError(''), 3000);
      return;
    }
    if (titleTrimmed.length < 5) {
      setError('Title must be at least 5 characters long');
      setTimeout(() => setError(''), 3000);
      return;
    }
    if (titleTrimmed.length > 200) {
      setError('Title must not exceed 200 characters');
      setTimeout(() => setError(''), 3000);
      return;
    }
    if (descTrimmed.length < 10) {
      setError('Description must be at least 10 characters long');
      setTimeout(() => setError(''), 3000);
      return;
    }
    if (descTrimmed.length > 5000) {
      setError('Description must not exceed 5000 characters');
      setTimeout(() => setError(''), 3000);
      return;
    }
    const selectedDate = new Date(dateValue);
    const today = new Date();
    today.setHours(23, 59, 59, 999);
    if (selectedDate > today) {
      setError('Complaint date cannot be in the future');
      setTimeout(() => setError(''), 3000);
      return;
    }

    try {
      const existing = (complaints || []).find((c) => c.id === editComplaintId);
      if (!existing) {
        setError('Complaint not found.');
        setTimeout(() => setError(''), 3000);
        return;
      }
      if (!canEditComplaint(existing)) {
        setError('You are not allowed to edit this complaint.');
        setTimeout(() => setError(''), 3000);
        return;
      }

      const sanitizedTitle = sanitizeInput(titleTrimmed);
      const sanitizedDescription = sanitizeInput(descTrimmed);
      
      await complaintService.updateComplaint(encodeURIComponent(editComplaintId), {
        title: sanitizedTitle,
        description: sanitizedDescription,
        date: dateValue,
        targetDepartment: deptTrimmed
      });

      setShowEditModal(false);
      setEditComplaintId(null);
      setMessage('Complaint updated successfully');
      setTimeout(() => setMessage(''), 3000);
      loadComplaints();
    } catch {
      setError('Failed to update complaint. Please try again.');
      setTimeout(() => setError(''), 3000);
    }
  };

  const liveUserComplaints = useMemo(() => {
    if (!currentUser) return [];
    // Show stats for all complaints in this lodge, not just the current user's
    return (complaints || []).filter(
      (c) => c.company === currentUser?.company && c.lodge === currentUser?.lodge
    );
  }, [complaints, currentUser]);
  const totalCount = liveUserComplaints.length;
  const pendingCount = liveUserComplaints.filter((c) => c.status === 'Pending').length;
  const inProgressCount = liveUserComplaints.filter((c) => c.status === 'In Progress').length;
  const solvedCount = liveUserComplaints.filter((c) => c.status === 'Solved').length;

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Navigation Header */}
      <nav className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-3 items-center h-16">
            {/* Left: Welcome */}
            <div className="flex items-center">
              <WelcomeBanner name={currentUser?.name || ''} role={currentUser?.role || ''} />
            </div>

            {/* Middle: Centered Stats */}
            <div className="flex items-center justify-center">
              <div className="flex items-center flex-wrap gap-2 text-xs sm:text-sm text-gray-700">
                <span className="px-2 py-1 rounded bg-gray-100">Total: {totalCount}</span>
                <span className="px-2 py-1 rounded bg-yellow-100 text-yellow-800">Pending: {pendingCount}</span>
                <span className="px-2 py-1 rounded bg-blue-100 text-blue-800">In Progress: {inProgressCount}</span>
                <span className="px-2 py-1 rounded bg-green-100 text-green-800">Solved: {solvedCount}</span>
              </div>
            </div>

            {/* Right: Search + Logout */}
            <div className="flex items-center space-x-4 justify-end">
              <input
                type="text"
                placeholder="Search complaints..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="border border-gray-300 rounded-md text-sm px-2 py-1 w-40"
              />
              <button
                onClick={handleLogout}
                className="flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium text-white bg-red-600 hover:bg-red-700"
              >
                <LogOut className="w-4 h-4" />
                Logout
              </button>
            </div>
          </div>
        </div>
      </nav>

      <div className="max-w-screen-2xl mx-auto py-6 sm:px-6 lg:px-8">
        {/* Mobile clock placed above tabs (top of layout) */}
        <div className="block sm:hidden text-xs font-bold text-gray-800 font-mono mb-2" aria-label="Clock">
          {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })}
        </div>

        {/* Tab Navigation with live clock */}
        <div className="border-b border-gray-200 mb-6">
          <div className="-mb-px flex items-center justify-between">
            <nav className="flex space-x-8">
              <button
                onClick={() => setActiveTab('submit')}
                className={`py-2 px-1 border-b-2 font-medium text-sm ${
                  activeTab === 'submit'
                    ? 'border-2'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
                style={{
                  borderColor: activeTab === 'submit' ? '#6A715B' : 'transparent',
                  color: activeTab === 'submit' ? '#6A715B' : 'inherit'
                }}
              >
                <Plus className="w-4 h-4 inline mr-2" />
                Submit New Complaint
              </button>
              <button
                onClick={() => {
                  setActiveTab('view');
                  loadComplaints();
                }}
                className={`py-2 px-1 border-b-2 font-medium text-sm ${
                  activeTab === 'view'
                    ? 'border-2'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
                style={{
                  borderColor: activeTab === 'view' ? '#6A715B' : 'transparent',
                  color: activeTab === 'view' ? '#6A715B' : 'inherit'
                }}
              >
                <FileText className="w-4 h-4 inline mr-2" />
                <span>View Complaints</span>
                <span className={`ml-2 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${totalUnseenResponses > 0 ? 'bg-red-100 text-red-800' : 'bg-gray-200 text-gray-700'}`}>
                  {totalUnseenResponses}
                </span>
              </button>
              <button
                onClick={() => setActiveTab('announcements')}
                className={`py-2 px-1 border-b-2 font-medium text-sm ${
                  activeTab === 'announcements'
                    ? 'border-2'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
                style={{
                  borderColor: activeTab === 'announcements' ? '#6A715B' : 'transparent',
                  color: activeTab === 'announcements' ? '#6A715B' : 'inherit'
                }}
              >
                <Megaphone className="w-4 h-4 inline mr-2" />
                <span>Announcements</span>
                <span className={`ml-2 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${totalUnseenAnnouncements > 0 ? 'bg-red-100 text-red-800' : 'bg-gray-200 text-gray-700'}`}>
                  {totalUnseenAnnouncements}
                </span>
              </button>
            </nav>
            <div className="text-xs sm:text-xl font-bold text-gray-800 font-mono" aria-label="Clock">
              {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })}
            </div>
          </div>
        </div>

        {/* Submit Complaint Tab */}
        {activeTab === 'submit' && (
          <div className="bg-white shadow rounded-lg p-6">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-lg font-medium text-gray-900">Submit New Complaint</h2>
              <button
                type="button"
                onClick={() => setViewMode(!viewMode)}
                className="flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-colors"
                style={{
                  backgroundColor: viewMode ? '#6A715B' : 'transparent',
                  color: viewMode ? 'white' : '#6A715B',
                  border: viewMode ? 'none' : '2px solid #6A715B'
                }}
              >
                {viewMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                {viewMode ? 'Edit Mode' : 'View Mode'}
              </button>
            </div>
            
            {message && (
              <div className="mb-4 p-4 rounded-md bg-green-100 text-green-700">
                {message}
              </div>
            )}
            {error && (
              <div className="mb-4 p-4 rounded-md bg-red-100 text-red-700">
                {error}
              </div>
            )}

            {/* Mobile clock at top of the form */}
            <div className="block sm:hidden text-xs font-bold text-gray-800 font-mono mb-2" aria-label="Clock">
              {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })}
            </div>

            <form onSubmit={handleSubmit} className="space-y-6">
              <div>
                <label htmlFor="title" className="block text-sm font-medium text-gray-700 items-center gap-2">
                  <MessageSquare className="w-4 h-4" />
                  Title <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  id="title"
                  name="title"
                  value={formData.title}
                  onChange={handleChange}
                  maxLength={200}
                  className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-2 focus:border-2 sm:text-sm disabled:bg-gray-100 disabled:cursor-not-allowed"
                  style={{focusRingColor: '#6A715B', focusBorderColor: '#6A715B'}}
                  placeholder="Enter complaint title (max 200 characters)"
                  disabled={viewMode}
                />
                {formData.title.length > 0 && !viewMode && (
                  <p className="mt-1 text-xs text-gray-500">{formData.title.length}/200 characters</p>
                )}
              </div>

              <div>
                <label htmlFor="date" className="block text-sm font-medium text-gray-700 items-center gap-2">
                  <Calendar className="w-4 h-4" />
                  Date <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  id="date"
                  name="date"
                  value={formData.date}
                  onChange={handleChange}
                  max={new Date().toISOString().split('T')[0]}
                  className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-2 focus:border-2 sm:text-sm disabled:bg-gray-100 disabled:cursor-not-allowed"
                  style={{focusRingColor: '#6A715B', focusBorderColor: '#6A715B'}}
                  disabled={viewMode}
                />
              </div>

              <div>
                <label htmlFor="description" className="block text-sm font-medium text-gray-700 items-center gap-2">
                  <MessageSquare className="w-4 h-4" />
                  Description <span className="text-red-500">*</span>
                </label>
                <textarea
                  id="description"
                  name="description"
                  rows={4}
                  value={formData.description}
                  onChange={handleChange}
                  maxLength={5000}
                  className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-2 focus:border-2 sm:text-sm disabled:bg-gray-100 disabled:cursor-not-allowed"
                  style={{focusRingColor: '#6A715B', focusBorderColor: '#6A715B'}}
                  placeholder="Describe your complaint in detail... (max 5000 characters)"
                  disabled={viewMode}
                />
                {formData.description.length > 0 && !viewMode && (
                  <p className="mt-1 text-xs text-gray-500">{formData.description.length}/5000 characters</p>
                )}
              </div>

              {/* Attachments */}
              <div>
                <label htmlFor="attachments" className="block text-sm font-medium text-gray-700 mb-2">Attachments</label>
                <input
                  id="attachments"
                  type="file"
                  accept="*/*"
                  multiple
                  className="text-sm"
                  onChange={async (e) => {
                    const files = Array.from(e.target.files || []);
                    if (!files.length) return;

                    // Validate files
                    const validFiles = [];
                    const invalidFiles = [];
                    
                    for (const file of files) {
                      if (!isValidFileType(file)) {
                        invalidFiles.push(`${file.name} - Invalid file type`);
                        continue;
                      }
                      if (!isValidFileSize(file, 10)) {
                        invalidFiles.push(`${file.name} - File too large (max 10MB)`);
                        continue;
                      }
                      validFiles.push(file);
                    }

                    if (invalidFiles.length > 0) {
                      setError(`Invalid files: ${invalidFiles.join(', ')}`);
                      setTimeout(() => setError(''), 5000);
                    }

                    if (validFiles.length === 0) {
                      e.target.value = '';
                      return;
                    }

                    // Check total attachment size (max 50MB total)
                    const totalSize = validFiles.reduce((sum, file) => sum + file.size, 0);
                    const existingSize = attachments.reduce((sum, att) => sum + (att.size || 0), 0);
                    if (totalSize + existingSize > 50 * 1024 * 1024) {
                      setError('Total attachment size cannot exceed 50MB');
                      setTimeout(() => setError(''), 5000);
                      e.target.value = '';
                      return;
                    }

                    try {
                      const results = validFiles.map((file) => ({
                        file,
                        name: sanitizeInput(file.name),
                        type: file.type,
                        size: file.size
                      }));
                      setAttachments((prev) => [...prev, ...results]);
                      if (validFiles.length > 0 && invalidFiles.length === 0) {
                        setMessage(`${validFiles.length} file(s) added successfully`);
                        setTimeout(() => setMessage(''), 3000);
                      }
                    } catch (err) {
                      setError('Failed to read some files');
                    }
                    e.target.value = '';
                  }}
                />

                {attachments.length > 0 && (
                  <div className="mt-3 p-3 bg-gray-50 rounded border">
                    <p className="text-sm font-medium text-gray-700 mb-2">Selected files ({attachments.length}):</p>
                    <ul className="max-h-28 overflow-y-auto text-sm text-gray-700 list-disc pl-5 space-y-1">
                      {attachments.map((f, idx) => (
                        <li key={idx} className="flex items-center justify-between gap-2">
                          <span className="truncate">{f.name}</span>
                          <button
                            type="button"
                            className="text-red-600 text-xs hover:underline"
                            onClick={() => setAttachments(prev => prev.filter((_, i) => i !== idx))}
                          >
                            remove
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="targetDepartment" className="block text-sm font-medium text-gray-700 items-center gap-2">
                  <Building className="w-4 h-4" />
                  Send To Department <span className="text-red-500">*</span>
                </label>
                {/* Instructional text removed per request */}
                <select
                  id="targetDepartment"
                  name="targetDepartment"
                  value={formData.targetDepartment}
                  onChange={handleChange}
                  className="mt-1 block w-full pl-3 pr-10 py-2 text-base border-gray-300 focus:outline-none focus:ring-2 focus:border-2 sm:text-sm rounded-md"
                  style={{focusRingColor: '#6A715B', focusBorderColor: '#6A715B'}}
                  disabled={viewMode}
                >
                  <option value="">Select Department</option>
                  {MANAGEMENT_DEPARTMENTS.map(dep => (
                    <option key={dep} value={dep}>{dep}</option>
                  ))}
                </select>
              </div>

              <div>
                <button
                  type="submit"
                  disabled={loading || viewMode}
                  className="group relative w-full flex justify-center items-center py-2 px-4 border border-transparent text-xs sm:text-sm font-medium rounded-md text-white disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors"
                  style={{backgroundColor: '#6A715B'}}
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Submitting...
                    </>
                  ) : (
                    'Submit Complaint'
                  )}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* View Complaints Tab */}
        {activeTab === 'view' && (
          <div className="bg-white shadow rounded-lg">
            <div className="px-6 py-4 border-b border-gray-200">
              <h2 className="text-lg font-medium text-gray-900">{currentUser?.lodge || 'Your'} Complaints</h2>
            </div>
            
            <div className="overflow-x-auto">
              {loadingComplaints ? (
                <div className="py-12 text-center text-gray-500">Loading complaints...</div>
              ) : totalFiltered === 0 ? (
                <div className="text-center py-12">
                  <p className="text-gray-500">{search ? 'No complaints match your search.' : 'No complaints submitted yet.'}</p>
                </div>
              ) : (
                <>
                <div className="block sm:hidden">
                  {pagedComplaints.map((complaint) => {
                    const responses = getResponses(complaint);
                    const unseen = getUnseenCount(complaint);
                    // eslint-disable-next-line no-unused-vars
                    const allowEdit = canEditComplaint(complaint);
                    return (
                      <div key={complaint.id} className="p-4 border-b">
                        <div className="text-sm font-medium text-gray-900">{complaint.title}</div>
                        <div className="text-xs text-gray-600">{new Date(complaint.date).toLocaleDateString()} • {complaint.targetDepartment}</div>
                        <div className="mt-2 text-sm text-gray-900 whitespace-pre-wrap break-words">{complaint.description}</div>
                        <div className="mt-2 flex items-center justify-between gap-2 flex-wrap">
                          <span className={`inline-flex px-2 py-1 text-[11px] font-semibold rounded-full ${getStatusColor(complaint.status)}`}>{complaint.status}</span>
                          <div className="flex items-center gap-2 flex-wrap">
                            {Array.isArray(complaint.attachments) && complaint.attachments.length > 0 && (
                              <button
                                type="button"
                                onClick={() => { setSelectedComplaint(complaint); setActiveAttachmentIndex(0); setShowAttachmentModal(true); }}
                                className="h-8 px-3 rounded-md text-xs font-medium border border-gray-300 text-purple-700 hover:bg-purple-50"
                              >
                                Preview
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handlePrint(complaint)}
                              className="h-8 px-3 rounded-md text-xs font-medium border border-gray-300 text-gray-700 hover:bg-gray-50"
                            >
                              <Printer className="w-3 h-3 inline mr-1" />
                              Print
                            </button>
                            <button
                              type="button"
                              onClick={() => openResponsesModal(complaint)}
                              className="h-8 px-3 rounded-md text-xs font-medium border border-gray-300 text-gray-700 hover:bg-gray-50"
                            >
                              Responses {unseen > 0 ? `(${unseen})` : `(${responses.length})`}
                            </button>

                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <table className="hidden sm:table min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Date
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Title
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Department
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Description
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Status
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Attachments
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Department Response
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Responses
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {pagedComplaints.map((complaint) => (
                      <tr key={complaint.id}>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {new Date(complaint.date).toLocaleDateString()}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {complaint.title}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {complaint.targetDepartment}
                        </td>
                        <td className="px-6 py-4 text-sm text-gray-900 align-top">
                          <p className="whitespace-normal break-words max-w-md">
                            {complaint.description}
                          </p>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${getStatusColor(complaint.status)}`}>
                            {complaint.status}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {Array.isArray(complaint.attachments) && complaint.attachments.length > 0 ? (
                            <span className="inline-flex items-center gap-1 text-xs text-gray-700">
                              <span className="px-2 py-0.5 rounded bg-gray-100">{complaint.attachments.length}</span>
                              file(s)
                            </span>
                          ) : '—'}
                        </td>
                        <td className="px-6 py-4 text-sm text-gray-900">
                          {(() => {
                            const dept = complaint.targetDepartment;
                            let resp = complaint.responses && dept ? complaint.responses[dept] : null;
                            if (!resp && complaint.hrResponse) {
                              resp = {
                                text: complaint.hrResponse,
                                department: 'HR department',
                                respondedAt: complaint.hrRespondedAt || new Date().toISOString()
                              };
                            }
                            const text = resp && resp.text ? resp.text : '';
                            const unseen = getUnseenCount(complaint);
                            return text ? (
                              <div className="flex items-center gap-2">
                                <button type="button" onClick={() => openResponsesModal(complaint)} className="text-left whitespace-pre-wrap break-words max-w-md hover:bg-gray-50 rounded px-1">
                                  {text}
                                </button>
                                {unseen > 0 && (
                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-red-100 text-red-800">New</span>
                                )}
                              </div>
                            ) : (
                              <span className="text-gray-400">No response yet</span>
                            );
                          })()}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm">
                          {(() => {
                            const responses = getResponses(complaint);
                            const unseen = getUnseenCount(complaint);
                            return (
                              <button
                                type="button"
                                onClick={() => openResponsesModal(complaint)}
                                className={`inline-flex items-center px-3 py-1 rounded-md text-xs font-medium border border-gray-300 text-gray-700 hover:bg-gray-50`}
                              >
                                <MessageSquare className="w-4 h-4 mr-1" />
                                {unseen > 0 ? `${unseen} new` : `${responses.length} total`}
                              </button>
                            );
                          })()}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm">
                          <div className="flex items-center gap-2 flex-wrap">
                            {Array.isArray(complaint.attachments) && complaint.attachments.length > 0 && (
                              <button
                                type="button"
                                onClick={() => { setSelectedComplaint(complaint); setActiveAttachmentIndex(0); setShowAttachmentModal(true); }}
                                className="h-8 px-3 rounded-md text-xs font-medium border border-gray-300 text-purple-700 hover:bg-purple-50"
                              >
                                Preview
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handlePrint(complaint)}
                              className="h-8 px-3 rounded-md text-xs font-medium border border-gray-300 text-gray-700 hover:bg-gray-50"
                            >
                              <Printer className="w-3 h-3 inline mr-1" />
                              Print
                            </button>

                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </>
              )}
            </div>

            {/* Pagination Controls - Always visible */}
            <div className="px-6 py-4 border-t border-gray-200 bg-white flex items-center justify-between shadow-sm">
              <div className="text-sm font-medium text-gray-700">
                Showing {showingStart} to {showingEnd} of {totalFiltered} complaints
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  className="px-2 py-1 text-xs font-semibold text-white rounded-md shadow-sm transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  style={{ 
                    backgroundColor: currentPage === 1 ? '#9CA3AF' : '#6A715B'
                  }}
                  onClick={() => { if (currentPage > 1) setPage(currentPage - 1); }}
                  disabled={currentPage <= 1}
                  onMouseEnter={(e) => {
                    if (currentPage > 1) {
                      e.target.style.backgroundColor = '#5A604B';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (currentPage > 1) {
                      e.target.style.backgroundColor = '#6A715B';
                    }
                  }}
                >
                  ← Prev
                </button>
                <span className="text-sm font-medium text-gray-700">
                  Page {currentPage} of {totalPagesFiltered}
                </span>
                <button
                  type="button"
                  className="px-2 py-1 text-xs font-semibold text-white rounded-md shadow-sm transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  style={{ 
                    backgroundColor: currentPage >= totalPagesFiltered ? '#9CA3AF' : '#6A715B'
                  }}
                  onClick={() => { if (currentPage < totalPagesFiltered) setPage(currentPage + 1); }}
                  disabled={currentPage >= totalPagesFiltered}
                  onMouseEnter={(e) => {
                    if (currentPage < totalPagesFiltered) {
                      e.target.style.backgroundColor = '#5A604B';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (currentPage < totalPagesFiltered) {
                      e.target.style.backgroundColor = '#6A715B';
                    }
                  }}
                >
                  Next →
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Announcements Tab */}
        {activeTab === 'announcements' && (
          <div className="bg-white shadow rounded-lg">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-5 h-5 text-gray-600" />
                <h2 className="text-lg font-semibold text-gray-900">Announcements</h2>
              </div>
              <div className="text-sm text-gray-600 flex items-center gap-2">
                <Building className="w-4 h-4" />
                <span>{currentUser?.company || ''} • {currentUser?.lodge || ''}</span>
              </div>
            </div>

            <div className="p-6">
              {announcements.length === 0 ? (
                <div className="text-center py-16">
                  <p className="text-gray-500">No announcements available</p>
                  <p className="text-xs text-gray-400 mt-1">You'll see new items here when management publishes them</p>
                </div>
              ) : (() => {
                const totalPages = Math.max(1, Math.ceil(announcements.length / pageSize));
                // Ensure page is not out of range
                const validPage = Math.min(Math.max(1, announcePage), totalPages);
                if (validPage !== announcePage) {
                  setTimeout(() => setAnnouncePage(validPage), 0);
                }
                const startIdx = (validPage - 1) * pageSize;
                const paged = announcements.slice(startIdx, startIdx + pageSize);
                const lastSeen = annSeenAtMs;
                return (
                  <>
                    <div className="space-y-4">
                      {paged.map((a, idx) => {
                        const createdMs = a.date ? new Date(a.date).getTime() : (a.createdAt ? new Date(a.createdAt).getTime() : 0);
                        const isNew = createdMs > lastSeen;
                        const recipientsLabel = a.recipientsMode === 'all' ? 'All lodges and camps' : 'Selected';
                        return (
                          <div
                            key={idx}
                            className="p-4 bg-white rounded-lg border shadow-sm border-l-4"
                            style={{ borderLeftColor: '#6A715B' }}
                          >
                            <div className="flex items-start justify-between">
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="text-lg font-semibold text-gray-900">{a.title || 'Announcement'}</span>
                                  {isNew && (
                                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-red-100 text-red-800">New</span>
                                  )}
                                </div>
                                <div className="mt-1 text-xs text-gray-600 flex items-center gap-2 flex-wrap">
                                  <Calendar className="w-4 h-4" />
                                  <span>{a.date ? new Date(a.date).toLocaleString() : (a.createdAt ? new Date(a.createdAt).toLocaleString() : '—')}</span>
                                  <span className="mx-2">•</span>
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-700">{recipientsLabel}</span>
                                  {a.department && (
                                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-700">From: {a.department}</span>
                                  )}
                                </div>
                              </div>
                            </div>
                            <div className="mt-3 text-gray-900 text-sm whitespace-pre-wrap leading-relaxed">
                              {a.message || a.text || ''}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <div className="flex items-center justify-between px-2 py-4 border-t border-gray-200 mt-6">
                      <span className="text-sm text-gray-600">Page {validPage} of {totalPages}</span>
                      <div className="flex items-center gap-2">
                        <button
          type="button"
          className={`px-2 py-1 rounded-md text-xs font-medium border ${validPage <= 1 ? 'text-gray-400 border-gray-200 cursor-not-allowed' : 'text-gray-700 border-gray-300 hover:bg-gray-50'}`}
          onClick={() => { if (validPage > 1) setAnnouncePage(validPage - 1); }}
          disabled={validPage <= 1}
        >
          ← Prev
        </button>
                        <button
          type="button"
          className={`px-2 py-1 rounded-md text-xs font-medium border ${validPage >= totalPages ? 'text-gray-400 border-gray-200 cursor-not-allowed' : 'text-gray-700 border-gray-300 hover:bg-gray-50'}`}
          onClick={() => { if (validPage < totalPages) setAnnouncePage(validPage + 1); }}
          disabled={validPage >= totalPages}
        >
          Next →
        </button>
                      </div>
                    </div>
                  </>
                );
              })()}
            </div>
          </div>
        )}

        
      </div>
      {showResponsesModal && selectedComplaint && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-2xl w-full mx-4 max-h-[80vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-medium text-gray-900">Responses for: {selectedComplaint.title}</h3>
              <button
                type="button"
                onClick={() => {
                  setShowResponsesModal(false);
                  setSelectedComplaint(null);
                }}
                className="h-10 w-10 flex items-center justify-center text-gray-400 hover:text-gray-600"
              >
                ×
              </button>
            </div>
            {getResponses(selectedComplaint).length === 0 ? (
              <p className="text-sm text-gray-600">No responses yet.</p>
            ) : (
              <div className="space-y-3">
                {getResponses(selectedComplaint).map((resp, idx) => (
                  <div key={idx} className="p-3 bg-gray-50 rounded border">
                    <div className="text-sm text-gray-700">
                      <span className="font-medium">{resp.department}</span> • {new Date(resp.respondedAt).toLocaleString()}
                    </div>
                    <div className="mt-2 text-sm text-gray-900 whitespace-pre-wrap">{resp.text}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
      {showEditModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-2xl w-full mx-4 max-h-[85vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-medium text-gray-900">Edit Complaint</h3>
              <button
                type="button"
                onClick={() => {
                  setShowEditModal(false);
                  setEditComplaintId(null);
                }}
                className="h-10 w-10 flex items-center justify-center text-gray-400 hover:text-gray-600"
              >
                ×
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label htmlFor="editTitle" className="block text-sm font-medium text-gray-700 items-center gap-2">
                  <MessageSquare className="w-4 h-4" />
                  Title <span className="text-red-500">*</span>
                </label>
                <input
                  id="editTitle"
                  type="text"
                  value={editForm.title}
                  onChange={(e) => setEditForm((p) => ({ ...p, title: e.target.value }))}
                  maxLength={200}
                  className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-2 focus:border-2 sm:text-sm"
                  style={{focusRingColor: '#6A715B', focusBorderColor: '#6A715B'}}
                />
              </div>

              <div>
                <label htmlFor="editDate" className="block text-sm font-medium text-gray-700 items-center gap-2">
                  <Calendar className="w-4 h-4" />
                  Date <span className="text-red-500">*</span>
                </label>
                <input
                  id="editDate"
                  type="date"
                  value={editForm.date}
                  onChange={(e) => setEditForm((p) => ({ ...p, date: e.target.value }))}
                  max={new Date().toISOString().split('T')[0]}
                  className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-2 focus:border-2 sm:text-sm"
                  style={{focusRingColor: '#6A715B', focusBorderColor: '#6A715B'}}
                />
              </div>

              <div>
                <label htmlFor="editDescription" className="block text-sm font-medium text-gray-700 items-center gap-2">
                  <MessageSquare className="w-4 h-4" />
                  Description <span className="text-red-500">*</span>
                </label>
                <textarea
                  id="editDescription"
                  rows={5}
                  value={editForm.description}
                  onChange={(e) => setEditForm((p) => ({ ...p, description: e.target.value }))}
                  maxLength={5000}
                  className="mt-1 block w-full border-gray-300 rounded-md shadow-sm focus:ring-2 focus:border-2 sm:text-sm"
                  style={{focusRingColor: '#6A715B', focusBorderColor: '#6A715B'}}
                />
              </div>

              <div>
                <label htmlFor="editTargetDepartment" className="block text-sm font-medium text-gray-700 items-center gap-2">
                  <Building className="w-4 h-4" />
                  Send To Department <span className="text-red-500">*</span>
                </label>
                <select
                  id="editTargetDepartment"
                  value={editForm.targetDepartment}
                  onChange={(e) => setEditForm((p) => ({ ...p, targetDepartment: e.target.value }))}
                  className="mt-1 block w-full pl-3 pr-10 py-2 text-base border-gray-300 focus:outline-none focus:ring-2 focus:border-2 sm:text-sm rounded-md"
                  style={{focusRingColor: '#6A715B', focusBorderColor: '#6A715B'}}
                >
                  <option value="">Select Department</option>
                  {MANAGEMENT_DEPARTMENTS.map(dep => (
                    <option key={dep} value={dep}>{dep}</option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowEditModal(false);
                    setEditComplaintId(null);
                  }}
                  className="px-4 py-2 rounded-md text-sm font-medium border border-gray-300 text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleEditSave}
                  className="px-4 py-2 rounded-md text-sm font-medium text-white"
                  style={{ backgroundColor: '#6A715B' }}
                >
                  Save Changes
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Attachment Preview Modal */}
      {showAttachmentModal && selectedComplaint && Array.isArray(selectedComplaint.attachments) && (
        <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
          <div className="relative top-6 mx-auto p-5 border w-[1100px] max-w-[98vw] shadow-lg rounded-md bg-white">
            <div className="flex justify-between items-center mb-3">
              <h3 className="text-lg font-medium text-gray-900">Attachments ({selectedComplaint.attachments.length})</h3>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handlePrintAttachment(selectedComplaint.attachments[activeAttachmentIndex], selectedComplaint)}
                  disabled={!selectedComplaint.attachments || selectedComplaint.attachments.length === 0}
                  className="bg-gray-600 hover:bg-gray-700 text-white px-3 py-1 rounded text-xs disabled:opacity-50"
                >
                  Print
                </button>
                <button onClick={() => setShowAttachmentModal(false)} className="text-gray-600 hover:text-gray-900">✕</button>
              </div>
            </div>
            <div className="flex gap-4">
              <div className="w-1/3 max-h-[78vh] overflow-auto border rounded">
                <ul className="divide-y divide-gray-200">
                  {selectedComplaint.attachments.map((att, idx) => (
                    <li key={idx} className={`p-2 text-sm cursor-pointer ${idx === activeAttachmentIndex ? 'bg-gray-100' : ''}`} onClick={() => setActiveAttachmentIndex(idx)}>
                      <div className="flex items-center justify-between">
                        <span className="truncate mr-2">{att.name || `Attachment ${idx+1}`}</span>
                        <a
                          href={att.url}
                          download={att.name || `attachment-${idx+1}`}
                          className="text-blue-600 hover:underline ml-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          Download
                        </a>
                      </div>
                      <div className="text-xs text-gray-500 mt-1">{att.type || 'file'} {att.size ? `• ${(att.size/1024).toFixed(1)} KB` : ''}</div>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="flex-1 min-h-[78vh] border rounded flex items-center justify-center bg-gray-50">
                {(() => {
                  const att = selectedComplaint.attachments[activeAttachmentIndex];
                  if (!att) return null;
                  const type = att.type || '';
                  const style = {
                    transform: `scale(${attachmentZoom}) rotate(${attachmentRotation}deg)`,
                    transition: 'transform 0.2s ease-in-out'
                  };

                  if (type.startsWith('image/')) {
                    return (
                      <div className="p-4">
                        <img 
                          src={att.url} 
                          alt={att.name || 'attachment'} 
                          style={style}
                          className="max-h-full max-w-full object-contain shadow-lg rounded"
                        />
                      </div>
                    );
                  }
                  
                  if (type === 'application/pdf') {
                    return (
                      <div className="w-full h-full p-4">
                        <iframe 
                          title={att.name || 'attachment'} 
                          src={att.url} 
                          className="w-full h-full border-0 rounded shadow-lg"
                          style={attachmentZoom !== 1 ? style : {}}
                        />
                      </div>
                    );
                  }
                  
                  if (type.startsWith('text/')) {
                    return (
                      <div className="p-8 max-w-4xl">
                        <div className="bg-white rounded-lg shadow-lg p-6" style={style}>
                          <div className="text-sm text-gray-800 whitespace-pre-wrap font-mono">
                            <div className="text-center text-gray-500">
                              <FileType className="w-16 h-16 mx-auto mb-4" />
                              <p>Text file preview</p>
                              <p className="text-xs mt-2">Download to view full content</p>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  }
                  
                  return (
                    <div className="text-center p-8">
                      <div className="bg-white rounded-lg shadow-lg p-8 max-w-md mx-auto">
                        <File className="w-16 h-16 mx-auto text-gray-400 mb-4" />
                        <h3 className="text-lg font-medium text-gray-900 mb-2">
                          {att.name || 'Unknown File'}
                        </h3>
                        <p className="text-sm text-gray-600 mb-4">
                          Preview not available for this file type
                        </p>
                        <div className="text-xs text-gray-500 space-y-1">
                          <div>Type: {att.type || 'Unknown'}</div>
                          {att.size && <div>Size: {(att.size / 1024).toFixed(1)} KB</div>}
                        </div>
                        <div className="mt-6 space-x-3">
                          <a
                            href={att.url}
                            download={att.name || `attachment-${activeAttachmentIndex + 1}`}
                            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white rounded-md"
                            style={{backgroundColor: '#6A715B'}}
                          >
                            <Download className="w-4 h-4" />
                            Download File
                          </a>
                          <button
                            onClick={() => handlePrintAttachment(att, selectedComplaint)}
                            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium border border-gray-300 text-gray-700 hover:bg-gray-50 rounded-md"
                          >
                            <Printer className="w-4 h-4" />
                            Print Details
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

export default LodgeDashboard;
