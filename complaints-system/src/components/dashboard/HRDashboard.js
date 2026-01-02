import React, { useState, useEffect, useCallback, useMemo } from 'react';
import WelcomeBanner from '../common/WelcomeBanner';
import { useAuth } from '../../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { Printer, File, FileType, Download, FileText, MessageSquare, Megaphone, Loader2 } from 'lucide-react';
import { sanitizeInput } from '../../utils/security';
import ConfirmDialog from '../common/ConfirmDialog';
import { complaintService } from '../../services/complaintService';
import { announcementService } from '../../services/announcementService';
import { LODGE_OPTIONS, FULL_ACCESS_DEPARTMENTS } from '../../utils/constants';

function HRDashboard() {
  const { currentUser, logout } = useAuth();
  const navigate = useNavigate();
  const [complaints, setComplaints] = useState([]);
  const [selectedComplaint, setSelectedComplaint] = useState(null);
  const [showResponseModal, setShowResponseModal] = useState(false);
  const [responseText, setResponseText] = useState('');
  const [message, setMessage] = useState('');
  const [respondLoading, setRespondLoading] = useState(false);
  
  const [announcementText, setAnnouncementText] = useState('');
  const [announcementTitle, setAnnouncementTitle] = useState('');
  const [announcementLoading, setAnnouncementLoading] = useState(false);
  const [announcements, setAnnouncements] = useState([]);
  const [announcementAttachments, setAnnouncementAttachments] = useState([]);
  const [announcementDate, setAnnouncementDate] = useState('');
  const [recipientsMode, setRecipientsMode] = useState('all'); // 'all' | 'selected'
  const [selectedLodges, setSelectedLodges] = useState([]);
  const [showAttachmentModal, setShowAttachmentModal] = useState(false);
  const [activeAttachmentIndex, setActiveAttachmentIndex] = useState(0);
  // Removed overlay/loading animation after login
  const [newComplaintsCount, setNewComplaintsCount] = useState(0);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [complaintToDelete, setComplaintToDelete] = useState(null);
  // Management filters and sorting
  const [filters, setFilters] = useState({ startDate: '', endDate: '', staffName: '', department: '', status: '' });
  const [sort, setSort] = useState({ key: 'date', dir: 'desc' });
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const [activeTab, setActiveTab] = useState('complaints');
  // Live clock in header tabs
  const [currentTime, setCurrentTime] = useState(new Date());
  useEffect(() => {
    const interval = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);

  const toggleSort = (key) => {
    setSort((prev) => ({
      key,
      dir: prev.key === key && prev.dir === 'asc' ? 'desc' : 'asc',
    }));
  };

  const filteredComplaints = useMemo(() => {
    // Server handles: date range, status, department, staffName
    // Client-side only handles: search (text search across multiple fields)
    const norm = (s) => (s || '').toString().toLowerCase();

    let result = complaints.filter((c) => {
      // Only apply search filter client-side (server handles other filters)
      if (filters.search) {
        const q = norm(filters.search);
        const hay = [c.title, c.description, c.userName, c.company, c.lodge, c.targetDepartment, c.status]
          .map(norm)
          .join(' ');
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    // Sorting
    result = result.sort((a, b) => {
      const dir = sort.dir === 'asc' ? 1 : -1;
      const key = sort.key;
      let av = a[key];
      let bv = b[key];
      if (key === 'date') {
        av = a.date ? new Date(a.date).getTime() : 0;
        bv = b.date ? new Date(b.date).getTime() : 0;
      } else {
        av = (av || '').toString().toLowerCase();
        bv = (bv || '').toString().toLowerCase();
      }
      if (av < bv) return -1 * dir;
      if (av > bv) return 1 * dir;
      return 0;
    });

    return result;
  }, [complaints, filters, sort]);

  // Update pagination state when filteredComplaints changes
  useEffect(() => {
    const total = filteredComplaints.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    setPagination({ total, page, pageSize, totalPages });
  }, [filteredComplaints, page, pageSize]);

  const pagedComplaints = useMemo(() => {
    const startIdx = (page - 1) * pageSize;
    return filteredComplaints.slice(startIdx, startIdx + pageSize);
  }, [filteredComplaints, page]);

  // Removed unused CSV export function to satisfy ESLint warnings.

  useEffect(() => {
    // Load all complaints
    loadComplaints();
    // Load announcements
    loadAnnouncements();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.department, filters.startDate, filters.endDate, filters.status, filters.department, filters.staffName]);

  // Removed overlay effect; still compute new complaints count without showing an overlay
  React.useEffect(() => {
    const dept = currentUser?.department || '';
    if (!dept) return;

    const isHRorDirectors = FULL_ACCESS_DEPARTMENTS.includes(dept);
    const relevantComplaints = isHRorDirectors 
      ? complaints
      : complaints.filter(c => c.targetDepartment === dept);
    const count = relevantComplaints.filter(c => !c.viewedByDepartments || !c.viewedByDepartments[dept]).length;
    setNewComplaintsCount(count);
  }, [complaints, currentUser?.department]);

  const [pagination, setPagination] = useState({ total: 0, page: 1, pageSize: 10, totalPages: 1 });
  
  const loadComplaints = useCallback(() => {
    complaintService.getComplaints({ page: 1, pageSize: 1000 })
      .then((data) => {
        const allComplaints = Array.isArray(data?.items) ? data.items : [];
        setComplaints(allComplaints);
      })
      .catch(() => {
        setComplaints([]);
      });
  }, []);
  
  // Polling for real-time updates (every 30 seconds)
  useEffect(() => {
    if (activeTab === 'complaints') {
      loadComplaints();
      const interval = setInterval(() => {
        loadComplaints();
      }, 30000); // 30 seconds
      return () => clearInterval(interval);
    }
  }, [activeTab, loadComplaints]);

  const loadAnnouncements = useCallback(() => {
    announcementService.getAnnouncements()
      .then((data) => setAnnouncements(Array.isArray(data?.items) ? data.items : []))
      .catch(() => setAnnouncements([]));
  }, []);


  const handleResponseSubmit = async () => {
    if (!selectedComplaint || !responseText.trim()) return;
    setRespondLoading(true);
    try {
      // Sanitize response text
      const sanitizedResponse = sanitizeInput(responseText.trim());

      await complaintService.addResponse(selectedComplaint.id, sanitizedResponse);

      loadComplaints();
      setMessage('Response added and complaint marked as solved!');
      setTimeout(() => setMessage(''), 3000);
      setShowResponseModal(false);
      setSelectedComplaint(null);
      setResponseText('');
    } catch (err) {
      setMessage(err?.data?.message || err?.message || 'Failed to add response. Please try again.');
    } finally {
      setRespondLoading(false);
    }
  };

  // Helpers: aggregate and sort structured department responses for a complaint
  const getResponses = useCallback((complaint) => {
    const responsesObj = complaint?.responses || {};
    return Object.values(responsesObj).sort((a, b) => new Date(b.respondedAt) - new Date(a.respondedAt));
  }, []);

  // Aggregate all responses across complaints for the Responses tab
  const allResponses = useMemo(() => {
    try {
      return (complaints || []).flatMap((c) => {
        const items = [];
        if (c.hrResponse) {
          items.push({
            type: 'HR',
            department: 'HR department',
            text: c.hrResponse,
            respondedAt: c.hrRespondedAt || c.resolvedAt || c.date,
            complaint: c,
          });
        }
        getResponses(c).forEach((r) => items.push({ type: 'Department', ...r, complaint: c }));
        return items;
      }).sort((a, b) => new Date(b.respondedAt) - new Date(a.respondedAt));
    } catch {
      return [];
    }
  }, [complaints, getResponses]);

  const handleDeleteClick = (complaintId) => {
    setComplaintToDelete(complaintId);
    setShowDeleteConfirm(true);
  };

  const handleDeleteComplaint = () => {
    if (!complaintToDelete) return;
    
    complaintService.deleteComplaint(complaintToDelete)
      .then(() => {
        loadComplaints();
        setMessage('Complaint deleted successfully');
        setTimeout(() => setMessage(''), 3000);
        setShowDeleteConfirm(false);
        setComplaintToDelete(null);
      })
      .catch((err) => {
        setMessage(err?.data?.message || err?.message || 'Failed to delete complaint. Please try again.');
        setShowDeleteConfirm(false);
        setComplaintToDelete(null);
      });
  };

  // Edit mode: add a new response (responseMode removed as it was unused)

  const openResponseModal = (complaint) => {
    setSelectedComplaint(complaint);
    const dept = (currentUser?.department || '').trim() || 'HR department';
    const existing =
      complaint?.responses?.[dept]?.text ||
      (dept === 'HR department' ? complaint?.hrResponse : '') ||
      '';
    setResponseText(existing);
    setShowResponseModal(true);
    if (complaint?.id) {
      if (complaint.status === 'Pending') {
        complaintService.updateStatus(complaint.id, 'In Progress')
          .then(() => {
            setMessage('Status updated to In Progress');
            setTimeout(() => setMessage(''), 3000);
            loadComplaints();
          })
          .catch(() => {
            setMessage('Failed to update status');
            setTimeout(() => setMessage(''), 3000);
          });
      }

      complaintService.markAsSeen(complaint.id).catch(() => {});
    }
  };

  // View mode function removed as it was unused

  // Compose and send announcements inline within the Announcements tab

  const handleAnnouncementSubmit = async () => {
    const title = (announcementTitle || '').trim();
    const messageText = (announcementText || '').trim();
    if (!title || !messageText) {
      setMessage('Please provide a title and message for the announcement');
      setTimeout(() => setMessage(''), 3000);
      return;
    }

    // Validate title length
    if (title.length > 200) {
      setMessage('Title must not exceed 200 characters');
      setTimeout(() => setMessage(''), 3000);
      return;
    }

    // Validate message length
    if (messageText.length > 5000) {
      setMessage('Message must not exceed 5000 characters');
      setTimeout(() => setMessage(''), 3000);
      return;
    }

    // Sanitize inputs
    const sanitizedTitle = sanitizeInput(title);
    const sanitizedMessage = sanitizeInput(messageText);

    const body = {
      title: sanitizedTitle,
      message: sanitizedMessage,
      recipientsMode: recipientsMode === 'all' ? 'all' : 'selected',
      recipients: recipientsMode === 'selected' ? [...selectedLodges] : [],
      date: announcementDate || new Date().toISOString()
    };

    try {
      const fd = new FormData();
      fd.append('title', body.title);
      fd.append('message', body.message);
      fd.append('recipientsMode', body.recipientsMode);
      fd.append('date', body.date);
      (body.recipients || []).forEach((l) => fd.append('recipients', l));
      (announcementAttachments || []).forEach((f) => fd.append('files', f, f.name));

      setAnnouncementLoading(true);
      await announcementService.createAnnouncement(fd);

      loadAnnouncements();
      setAnnouncementTitle('');
      setAnnouncementText('');
      setAnnouncementDate('');
      setSelectedLodges([]);
      setRecipientsMode('all');
      setAnnouncementAttachments([]);
      setMessage('Announcement sent successfully');
      setTimeout(() => setMessage(''), 3000);
    } catch (err) {
      setMessage(err?.data?.message || err?.message || 'Failed to send announcement');
    } finally {
      setAnnouncementLoading(false);
    }
  };
  

  const handleLogout = () => {
    logout();
    navigate('/login');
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

  const canDelete = (currentUser?.department || '').trim() === 'HR department';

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
          <div class="row"><span class="label">Staff Name:</span><span class="value">${complaint.userName || '-'}</span></div>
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

  return (
    <div className="min-h-screen bg-gray-100">
      {/* Navigation Header */}
      <nav className="bg-white shadow">
        <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="py-2 grid grid-cols-1 sm:grid-cols-3 items-center gap-2 sm:h-16">
            {/* Left: Animated Welcome Banner */}
            <div className="flex items-center">
              <WelcomeBanner name={currentUser?.name || ''} department={currentUser?.department || ''} role={currentUser?.role || ''} />
            </div>

            {/* Center: Stats */}
            <div className="flex items-center justify-center flex-wrap gap-2 text-xs sm:text-sm text-gray-700">
              <span className="px-2 py-1 rounded bg-gray-100">Total: {complaints.length}</span>
              <span className="px-2 py-1 rounded bg-yellow-100 text-yellow-800">Pending: {complaints.filter(c => c.status === 'Pending').length}</span>
              <span className="px-2 py-1 rounded bg-blue-100 text-blue-800">In Progress: {complaints.filter(c => c.status === 'In Progress').length}</span>
              <span className="px-2 py-1 rounded bg-green-100 text-green-800">Solved: {complaints.filter(c => c.status === 'Solved').length}</span>
            </div>

            {/* Right: Search and Logout */}
            <div className="flex items-center justify-end gap-2">
              <input
                type="text"
                placeholder="Search complaints..."
                value={filters.search || ''}
                onChange={(e) => { const v = e.target.value; setFilters(prev => ({...prev, search: v })); setPage(1); }}
                className="border border-gray-300 rounded-md text-xs sm:text-sm px-2 py-1 w-full sm:w-64"
              />
              <button
                onClick={handleLogout}
                className="bg-red-600 hover:bg-red-700 text-white px-3 py-1 rounded-md text-xs sm:text-sm font-medium"
              >
                Logout
              </button>
            </div>
          </div>
        </div>
      </nav>

      <div className="max-w-screen-2xl mx-auto py-6 sm:px-6 lg:px-8">
        <div className="px-4 py-6 sm:px-0">
          {/* Top bar additions moved; announcements removed */}

          {/* Complaints Section */}
          <div className="bg-white shadow rounded-lg">
            <div className="px-6 py-4 border-b border-gray-200">
              {/* Tabs: Complaints / Send Announcement / Announcements with clock at right */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-6">
                  <button
                    className={`py-2 px-1 border-b-2 font-medium text-sm ${activeTab === 'complaints' ? 'border-2' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'}`}
                    style={{ borderColor: activeTab === 'complaints' ? '#6A715B' : 'transparent', color: activeTab === 'complaints' ? '#6A715B' : 'inherit' }}
                    onClick={() => setActiveTab('complaints')}
                  >
                    <FileText className="w-4 h-4 inline mr-2" />
                    <span>Complaints</span>
                    <span className={`ml-2 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${newComplaintsCount > 0 ? 'bg-red-100 text-red-800' : 'bg-gray-200 text-gray-700'}`}>
                      {newComplaintsCount}
                    </span>
                  </button>
                  <button
                    className={`py-2 px-1 border-b-2 font-medium text-sm ${activeTab === 'responses' ? 'border-2' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'}`}
                    style={{ borderColor: activeTab === 'responses' ? '#6A715B' : 'transparent', color: activeTab === 'responses' ? '#6A715B' : 'inherit' }}
                    onClick={() => setActiveTab('responses')}
                  >
                    <MessageSquare className="w-4 h-4 inline mr-2" />
                    <span>Responses</span>
                  </button>
                  <button
                    className={`py-2 px-1 border-b-2 font-medium text-sm ${activeTab === 'sendAnnouncement' ? 'border-2' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'}`}
                    style={{ borderColor: activeTab === 'sendAnnouncement' ? '#6A715B' : 'transparent', color: activeTab === 'sendAnnouncement' ? '#6A715B' : 'inherit' }}
                    onClick={() => setActiveTab('sendAnnouncement')}
                  >
                    <Megaphone className="w-4 h-4 inline mr-2" />
                    <span>Send Announcement</span>
                  </button>
                  <button
                    className={`py-2 px-1 border-b-2 font-medium text-sm ${activeTab === 'announcements' ? 'border-2' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'}`}
                    style={{ borderColor: activeTab === 'announcements' ? '#6A715B' : 'transparent', color: activeTab === 'announcements' ? '#6A715B' : 'inherit' }}
                    onClick={() => setActiveTab('announcements')}
                  >
                    <Megaphone className="w-4 h-4 inline mr-2" />
                    <span>Announcements</span>
                  </button>
                </div>
                <div className="text-xl font-bold text-gray-800 font-mono" aria-label="Clock">
                  {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })}
                </div>
              </div>
            </div>

              {/* Management Toolbar (hidden on Send Announcement tab) */}
              {activeTab !== 'sendAnnouncement' && (
                <div className="px-6 py-4 border-b border-gray-200">
                  <div className="flex flex-wrap items-end gap-3">
                    {/* Date Range */}
                    <div className="flex items-end gap-2">
                      <div>
                        <label className="block text-xs text-gray-600">From</label>
                        <input type="date" value={filters.startDate || ''} onChange={(e) => setFilters(prev => ({...prev, startDate: e.target.value }))} className="border-gray-300 rounded-md text-sm px-2 py-1" />
                      </div>
                      <div>
                        <label className="block text-xs text-gray-600">To</label>
                        <input type="date" value={filters.endDate || ''} onChange={(e) => setFilters(prev => ({...prev, endDate: e.target.value }))} className="border-gray-300 rounded-md text-sm px-2 py-1" />
                      </div>
                    </div>

                    {/* Staff Name */}
                    <div>
                      <label className="block text-xs text-gray-600">Staff Name</label>
                      <input type="text" placeholder="e.g. John" value={filters.staffName || ''} onChange={(e) => setFilters(prev => ({...prev, staffName: e.target.value }))} className="border-gray-300 rounded-md text-sm px-2 py-1 w-40" />
                    </div>

                    {/* Department */}
                    <div>
                      <label className="block text-xs text-gray-600">Department</label>
                      <input type="text" placeholder="Department" value={filters.department || ''} onChange={(e) => setFilters(prev => ({...prev, department: e.target.value }))} className="border-gray-300 rounded-md text-sm px-2 py-1 w-36" />
                    </div>

                    {/* Status */}
                    <div>
                      <label className="block text-xs text-gray-600">Status</label>
                      <select value={filters.status || ''} onChange={(e) => setFilters(prev => ({...prev, status: e.target.value }))} className="border-gray-300 rounded-md text-sm px-2 py-1">
                        <option value="">All</option>
                        <option value="Pending">Pending</option>
                        <option value="In Progress">In Progress</option>
                        <option value="Solved">Solved</option>
                      </select>
                    </div>

                    {/* Reset */}
                    <div className="ml-auto flex items-end gap-2">
                      <button
                        onClick={() => { setFilters({ startDate: '', endDate: '', staffName: '', department: '', status: '', search: '' }); setPage(1); }}
                        className="bg-gray-200 hover:bg-gray-300 text-gray-800 px-3 py-1 rounded text-xs"
                      >
                        Reset
                      </button>
                    </div>
                  </div>
                </div>
              )}
          
            {message && (
              <div className={`mx-6 mt-4 p-4 rounded ${
                message.includes('successfully') 
                  ? 'bg-green-100 text-green-700' 
                  : 'bg-red-100 text-red-700'
              }`}>
                {message}
              </div>
            )}

            {activeTab === 'complaints' && (
              <>
                <div className="overflow-x-auto">
                  {filteredComplaints.length === 0 ? (
                    <div className="text-center py-12">
                      <p className="text-gray-500">No complaints submitted yet</p>
                    </div>
                  ) : (
                    <table className="min-w-full divide-y divide-gray-200">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer" onClick={() => toggleSort('date')}>
                            Date {sort.key === 'date' ? (sort.dir === 'asc' ? '▲' : '▼') : ''}
                          </th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Title
                          </th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Department
                          </th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Lodge/Camp
                          </th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer" onClick={() => toggleSort('userName')}>
                            Staff Name {sort.key === 'userName' ? (sort.dir === 'asc' ? '▲' : '▼') : ''}
                          </th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-3/4">
                            Description
                          </th>
                          <th className="px-6 py-4 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-200">
                        {pagedComplaints.map((complaint) => (
                          <tr key={complaint.id} className={`${!complaint.viewedByDepartments || !complaint.viewedByDepartments[currentUser?.department || ''] ? 'bg-blue-50' : ''}`}>
                            <td className="px-6 py-2 whitespace-nowrap text-sm text-gray-900">
                              {new Date(complaint.date).toLocaleDateString()}
                            </td>
                            <td className="px-6 py-2 text-sm text-gray-900">
                              <div className="font-medium">
                                {complaint.title}
                              </div>
                            </td>
                            <td className="px-6 py-2 whitespace-nowrap text-sm text-gray-900">
                              {complaint.targetDepartment || '—'}
                            </td>
                            
                            <td className="px-6 py-2 whitespace-nowrap text-sm text-gray-900">
                              {complaint.lodge}
                            </td>
                            <td className="px-6 py-2 whitespace-nowrap text-sm text-gray-900">
                              {complaint.userName}
                            </td>
                            <td className="px-6 py-2 text-sm text-gray-900 align-top">
                              <div className="line-clamp-7 whitespace-normal break-words">
                                {complaint.description}
                              </div>
                            </td>
                            <td className="px-6 py-2 whitespace-nowrap text-sm font-medium">
                              <div className="flex items-center space-x-2">
                                {complaint.hrResponse ? (
                                  <>
                                    <button
                                      onClick={() => openResponseModal(complaint)}
                                      className="bg-gray-600 hover:bg-gray-700 text-white px-3 py-1 rounded text-xs"
                                    >
                                      Respond
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    onClick={() => openResponseModal(complaint)}
                                    className="bg-green-600 hover:bg-green-700 text-white px-3 py-1 rounded text-xs"
                                  >
                                    Submit Response
                                  </button>
                                )}
                                {Array.isArray(complaint.attachments) && complaint.attachments.length > 0 && (
                                  <button
                                    onClick={() => { setSelectedComplaint(complaint); setActiveAttachmentIndex(0); setShowAttachmentModal(true); }}
                                    className="bg-purple-600 hover:bg-purple-700 text-white px-3 py-1 rounded text-xs"
                                  >
                                    Preview attachments
                                  </button>
                                )}
                                {canDelete && (
                                  <button
                                    onClick={() => handleDeleteClick(complaint.id)}
                                    className="bg-red-600 hover:bg-red-700 text-white px-3 py-1 rounded text-xs"
                                  >
                                    Delete
                                  </button>
                                )}
                                <button
                                  onClick={() => handlePrint(complaint)}
                                  className="bg-gray-600 hover:bg-gray-700 text-white px-3 py-1 rounded text-xs"
                                >
                                  Print
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
                {/* Pagination Controls - Always visible */}
                <div className="px-6 py-4 border-t border-gray-200 bg-white flex items-center justify-between shadow-sm">
                  <div className="text-sm font-medium text-gray-700">
                    Showing {((pagination.page - 1) * pagination.pageSize) + 1} to {Math.min(pagination.page * pagination.pageSize, pagination.total)} of {pagination.total} complaints
                  </div>
                  <div className="flex items-center gap-3">
                    <button
          type="button"
          className="px-2 py-1 text-xs font-semibold text-white rounded-md shadow-sm transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          style={{ 
            backgroundColor: pagination.page === 1 ? '#9CA3AF' : '#6A715B'
          }}
          onClick={() => setPage((p) => Math.max(1, p - 1))}
          disabled={pagination.page === 1}
          onMouseEnter={(e) => {
            if (pagination.page > 1) {
              e.target.style.backgroundColor = '#5A604B';
            }
          }}
          onMouseLeave={(e) => {
            if (pagination.page > 1) {
              e.target.style.backgroundColor = '#6A715B';
            }
          }}
        >
          ← Prev
        </button>
                    <span className="text-sm font-medium text-gray-700">
                      Page {pagination.page} of {pagination.totalPages}
                    </span>
                    <button
                      type="button"
                      className="px-2 py-1 text-xs font-semibold text-white rounded-md shadow-sm transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      style={{ 
                        backgroundColor: pagination.page === pagination.totalPages ? '#9CA3AF' : '#6A715B'
                      }}
                      onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                      disabled={pagination.page === pagination.totalPages}
                      onMouseEnter={(e) => {
                        if (pagination.page < pagination.totalPages) {
                          e.target.style.backgroundColor = '#5A604B';
                        }
                      }}
                      onMouseLeave={(e) => {
                        if (pagination.page < pagination.totalPages) {
                          e.target.style.backgroundColor = '#6A715B';
                        }
                      }}
                    >
                      Next →
                    </button>
                  </div>
                </div>
              </>
            )}

            {activeTab === 'sendAnnouncement' && (
              <div className="px-3 py-6">
                <div className="mb-4">
                  <h2 className="text-lg font-medium text-gray-900">Send Announcement</h2>
                  <div className="mt-3 space-y-3">
                    <div>
                      <label className="block text-sm font-medium text-gray-700">Title</label>
                      <input
                        type="text"
                        value={announcementTitle}
                        onChange={(e) => setAnnouncementTitle(e.target.value)}
                        maxLength={200}
                        className="w-full border-gray-300 rounded-md shadow-sm focus:ring-2 focus:ring-[#6A715B] focus:border-[#6A715B] sm:text-sm"
                        placeholder="Enter announcement title (max 200 characters)"
                      />
                      {announcementTitle.length > 0 && (
                        <p className="mt-1 text-xs text-gray-500">{announcementTitle.length}/200 characters</p>
                      )}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-sm font-medium text-gray-700">Date</label>
                        <input
                          type="date"
                          value={announcementDate}
                          onChange={(e) => setAnnouncementDate(e.target.value)}
                          className="w-full border-gray-300 rounded-md shadow-sm focus:ring-2 focus:ring-[#6A715B] focus:border-[#6A715B] sm:text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700">Recipients</label>
                        <div className="flex items-center gap-4 mt-1">
                          <label className="inline-flex items-center gap-2 text-sm">
                            <input
                              type="radio"
                              name="recipientsMode"
                              value="all"
                              checked={recipientsMode === 'all'}
                              onChange={(e) => setRecipientsMode(e.target.value)}
                            />
                            All lodges
                          </label>
                          <label className="inline-flex items-center gap-2 text-sm">
                            <input
                              type="radio"
                              name="recipientsMode"
                              value="selected"
                              checked={recipientsMode === 'selected'}
                              onChange={(e) => setRecipientsMode(e.target.value)}
                            />
                            Selected lodges
                          </label>
                        </div>
                      </div>
                    </div>
                    {recipientsMode === 'selected' && (
                      <div>
                        <label className="block text-sm font-medium text-gray-700">Choose lodges/camps</label>
                        <div className="max-h-40 overflow-auto p-2 grid grid-cols-2 gap-2">
                          {LODGE_OPTIONS.map((name) => {
                            const checked = selectedLodges.includes(name);
                            return (
                              <label key={name} className="inline-flex items-center gap-2 text-sm">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(e) => {
                                    if (e.target.checked) setSelectedLodges(prev => [...prev, name]);
                                    else setSelectedLodges(prev => prev.filter(n => n !== name));
                                  }}
                                />
                                {name}
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}
                    <div>
                      <label className="block text-sm font-medium text-gray-700">Message</label>
                      <textarea
                        rows={6}
                        value={announcementText}
                        onChange={(e) => setAnnouncementText(e.target.value)}
                        maxLength={5000}
                        className="w-full border-gray-300 rounded-md shadow-sm focus:ring-2 focus:ring-[#6A715B] focus:border-[#6A715B] sm:text-sm"
                        placeholder="Write your announcement... (max 5000 characters)"
                      />
                      {announcementText.length > 0 && (
                        <p className="mt-1 text-xs text-gray-500">{announcementText.length}/5000 characters</p>
                      )}
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700">Attachments</label>
                      <input
                        type="file"
                        multiple
                        onChange={(e) => setAnnouncementAttachments(Array.from(e.target.files || []))}
                        className="text-sm"
                      />
                      {announcementAttachments && announcementAttachments.length > 0 && (
                        <p className="text-xs text-gray-600 mt-1">{announcementAttachments.length} file(s) selected</p>
                      )}
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        onClick={handleAnnouncementSubmit}
                        disabled={announcementLoading}
                        className="group relative px-4 py-2 border border-transparent text-xs sm:text-sm font-medium rounded-md text-white disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors flex justify-center items-center"
                        style={{backgroundColor: '#6A715B'}}
                      >
                        {announcementLoading ? (
                          <>
                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                            Sending...
                          </>
                        ) : (
                          'Send Announcement'
                        )}
                      </button>
                      {message && (
                        <span className="text-sm" style={{color: '#6A715B'}}>{message}</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'announcements' && (
              <div className="px-6 py-4">
                <h2 className="text-lg font-medium text-gray-900">Announcements</h2>
                {announcements.length === 0 ? (
                  <div className="text-center py-12">
                    <p className="text-gray-500">No announcements available</p>
                  </div>
                ) : (
                  <div className="space-y-3 mt-3">
                    {announcements.map((a, idx) => (
                      <div key={idx} className="p-3 bg-gray-50 rounded border">
                        <div className="text-sm text-gray-700 flex items-center justify-between">
                          <div>
                            <span className="font-medium">{a.title || 'Announcement'}</span>
                            <span className="ml-2">• {a.date ? new Date(a.date).toLocaleString() : ''}</span>
                          </div>
                          <div className="text-xs text-gray-600">
                            {a.recipientsMode === 'all' ? 'All lodges' : `Selected lodges (${Array.isArray(a.recipients) ? a.recipients.length : 0})`}
                          </div>
                        </div>
                        <div className="mt-1 text-gray-900 text-sm whitespace-pre-wrap">{a.message || a.text || ''}</div>
                        {Array.isArray(a.attachments) && a.attachments.length > 0 && (
                          <div className="mt-2 text-xs text-gray-600">{a.attachments.length} attachment(s)</div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Responses Tab */}
            {activeTab === 'responses' && (
              <div className="px-6 py-6">
                <h2 className="text-lg font-medium text-gray-900 mb-4">Responses</h2>
                {allResponses.length === 0 ? (
                  <p className="text-sm text-gray-600">No responses yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-gray-200">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Complaint</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">From</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Company</th>
<th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Staff Name</th>
<th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Response</th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-200">
                        {allResponses.map((r, idx) => (
                          <tr key={idx}>
                            <td className="px-6 py-2 whitespace-nowrap text-sm text-gray-900">{r.respondedAt ? new Date(r.respondedAt).toLocaleString() : '—'}</td>
                            <td className="px-6 py-2 text-sm text-gray-900">
                              <div className="font-medium">{r.complaint?.title}</div>
                              <div className="text-xs text-gray-500">{r.complaint?.lodge} • {r.complaint?.userName}</div>
                            </td>
                            <td className="px-6 py-2 whitespace-nowrap text-sm text-gray-900">{r.type === 'HR' ? 'HR department' : (r.department || 'Department')}</td>
                            <td className="px-6 py-2 whitespace-nowrap text-sm text-gray-900">{r.complaint?.company || '—'}</td>
                            <td className="px-6 py-2 whitespace-nowrap text-sm">
                              {(() => {
                                const s = (r.complaint?.status || '').toLowerCase();
                                const label = r.complaint?.status || '—';
                                const cls = s === 'solved'
                                  ? 'bg-green-100 text-green-800'
                                  : s === 'in progress'
                                  ? 'bg-blue-100 text-blue-800'
                                  : s === 'pending'
                                  ? 'bg-yellow-100 text-yellow-800'
                                  : 'bg-gray-200 text-gray-700';
                                return <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${cls}`}>{label}</span>;
                              })()}
                            </td>
                            <td className="px-6 py-2 text-sm text-gray-900"><div className="whitespace-pre-wrap">{r.text}</div></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

          </div>
        </div>
      </div>

      {/* Overlay removed as requested */}

      {/* Response Modal: complaint summary on top, submit box below */}
      {showResponseModal && selectedComplaint && (
        <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
          <div className="relative top-16 mx-auto p-5 border w-[800px] max-w-[95vw] shadow-lg rounded-md bg-white">
            <div className="mt-1">
              <h3 className="text-lg font-semibold text-gray-900 mb-3">Respond to: {selectedComplaint.title}</h3>
              {/* Complaint summary chips */}
              <div className="flex flex-wrap gap-2 text-xs mb-4">
                <span className="px-2 py-1 rounded bg-gray-100 text-gray-700">Lodge: {selectedComplaint.lodge || '—'}</span>
                <span className="px-2 py-1 rounded bg-gray-100 text-gray-700">Date: {selectedComplaint.date ? new Date(selectedComplaint.date).toLocaleDateString() : '—'}</span>
                <span className="px-2 py-1 rounded bg-gray-100 text-gray-700">Staff: {selectedComplaint.userName || '—'}</span>
              </div>

              {/* Response form */}
              <label htmlFor="response" className="block text-sm font-medium text-gray-700 mb-2">Your Response to Staff</label>
              <textarea
                id="response"
                rows={6}
                value={responseText}
                onChange={(e) => setResponseText(e.target.value)}
                maxLength={5000}
                className="w-full border-gray-300 rounded-md shadow-sm focus:ring-2 focus:border-2 sm:text-sm"
                style={{focusRingColor: '#6A715B', focusBorderColor: '#6A715B'}}
                placeholder="Write a clear, professional response that addresses the complaint. (max 5000 characters)"
              />
              <div className="mt-1 text-xs text-gray-500">{responseText.length}/5000 characters</div>

              <div className="flex justify-end mt-4 gap-2">
                <button
                  onClick={() => { setShowResponseModal(false); setSelectedComplaint(null); setResponseText(''); }}
                  className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-200 hover:bg-gray-300 rounded-md"
                >
                  Cancel
                </button>
                <button
                  onClick={handleResponseSubmit}
                  disabled={respondLoading || !responseText.trim()}
                  className="group relative px-4 py-2 border border-transparent text-xs sm:text-sm font-medium rounded-md text-white disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors flex justify-center items-center"
                  style={{backgroundColor: '#6A715B'}}
                >
                  {respondLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Sending...
                    </>
                  ) : (
                    'Send Response'
                  )}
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
                    transform: 'none', // Zoom/Rotation removed as unused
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
                        />
                      </div>
                    );
                  }
                  
                  if (type.startsWith('text/')) {
                    return (
                      <div className="p-8 max-w-4xl">
                        <div className="bg-white rounded-lg shadow-lg p-6" style={style}>
                          <div className="text-sm text-gray-800 whitespace-pre-wrap font-mono">
                            {/* For text files, you might want to fetch and display content */}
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

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        isOpen={showDeleteConfirm}
        onClose={() => {
          setShowDeleteConfirm(false);
          setComplaintToDelete(null);
        }}
        onConfirm={handleDeleteComplaint}
        title="Delete Complaint"
        message="Are you sure you want to delete this complaint? This action cannot be undone."
        confirmText="Delete"
        cancelText="Cancel"
        variant="danger"
      />
    </div>
  );
}

export default HRDashboard;
