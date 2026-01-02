# Complaints System - React Frontend

A modern, responsive React.js frontend application for managing complaints between staff lodge users and HR officers.

## Features

### 🔐 Authentication System
- **Staff Lodge Users**: Sign up with email, lodge name, and OTP verification
- **HR Officers**: Single login account with restricted access
- **Password Recovery**: Forgot password functionality with OTP verification
- **Secure Routes**: Protected routes based on user type

### 👥 User Types

#### Staff Lodge Users
- Submit new complaints with lodge details
- View their submitted complaints
- Track complaint status and HR responses
- Cannot edit or delete submitted complaints

#### HR Officers
- View all complaints from all lodges
- Update complaint status (Pending → In Progress → Resolved)
- Add/edit responses to complaints
- Delete complaints if needed

### 🎨 UI/Design
- **Modern Design**: Clean, professional interface using Tailwind CSS
- **Purple Theme**: Primary color scheme with purple accents
- **Responsive Layout**: Works on desktop and mobile devices
- **User-Friendly**: Intuitive navigation and forms

## 🚀 Getting Started

### Prerequisites
- Node.js (version 14 or higher)
- npm or yarn package manager

### Installation

1. **Clone or navigate to the project directory**
   ```bash
   cd complaints-system
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Start the development server**
   ```bash
   npm start
   ```

4. **Open your browser**
   Navigate to `http://localhost:3000`

## 🔑 Default Login Credentials

### HR Officer
- **Email**: `hr@company.com`
- **Password**: `hr123`

### Staff Users
- Create new accounts through the signup page
- Each staff member gets their own login based on lodge location

## 📱 How to Use

### For Staff Users

1. **Sign Up**
   - Navigate to `/signup`
   - Fill in your details (name, email, lodge, password)
   - Verify OTP sent to your email
   - Login with your credentials

2. **Submit Complaints**
   - Login to access staff dashboard
   - Click "Submit New Complaint"
   - Fill in lodge name, date, and description
   - Submit the complaint

3. **View Complaints**
   - Switch to "View Complaints" tab
   - See all your submitted complaints
   - Track status and HR responses

### For HR Officers

1. **Login**
   - Use HR credentials: `hr@company.com` / `hr123`
   - Access HR dashboard

2. **Manage Complaints**
   - View all complaints from all lodges
   - Update complaint status using dropdown
   - Add/edit responses using "Add Response" button
   - Delete complaints if necessary

## 🛠️ Technical Details

### Built With
- **React.js** - Frontend framework
- **React Router** - Navigation and routing
- **Tailwind CSS** - Styling and responsive design
- **Context API** - State management
- **Local Storage** - Data persistence (demo purposes)

### Project Structure
```
src/
├── components/
│   ├── auth/
│   │   ├── Login.js
│   │   ├── SignUp.js
│   │   ├── ForgotPassword.js
│   │   └── ProtectedRoute.js
│   └── dashboard/
│       ├── StaffDashboard.js
│       └── HRDashboard.js
├── contexts/
│   └── AuthContext.js
├── App.js
└── index.js
```

### Key Features
- **OTP Verification**: Email verification for signup and password reset
- **Role-Based Access**: Different dashboards for staff and HR
- **Real-time Updates**: Immediate UI updates after actions
- **Form Validation**: Client-side validation for all forms
- **Responsive Design**: Mobile-friendly interface

## 🔒 Security Notes

This is a frontend-only demo application. In a production environment, you would need:

- **Backend API**: Secure server-side authentication
- **Database**: Proper data storage and retrieval
- **Email Service**: Real OTP delivery system
- **HTTPS**: Secure communication
- **Input Sanitization**: Server-side validation
- **Session Management**: Proper token handling

## 🚀 Available Scripts

- `npm start` - Runs the app in development mode
- `npm run build` - Builds the app for production
- `npm test` - Launches the test runner
- `npm run eject` - Ejects from Create React App (irreversible)

## 📝 Notes

- Data is stored in browser localStorage for demo purposes
- OTP generation is simulated (random 6-digit numbers)
- All authentication is client-side only
- This is a demonstration of UI/UX and frontend functionality

## 🤝 Contributing

Feel free to submit issues and enhancement requests!

## 📄 License

This project is for demonstration purposes.
