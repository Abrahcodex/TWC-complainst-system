/* eslint-disable testing-library/no-node-access */
import React from 'react';
import { render, screen } from '@testing-library/react';
import App from './App';
import { AuthProvider } from './contexts/AuthContext';
import ProtectedRoute from './components/auth/ProtectedRoute';
import { apiRequest } from './api/client';

jest.mock('./api/client', () => ({
  apiRequest: jest.fn(),
}));

jest.mock(
  'react-router-dom',
  () => {
    const React = jest.requireActual('react');

    function BrowserRouter({ children }) {
      return React.createElement(React.Fragment, null, children);
    }

    function Routes({ children }) {
      return React.createElement(React.Fragment, null, children);
    }

    function Route({ element }) {
      return React.createElement(React.Fragment, null, element);
    }

    function Navigate({ to }) {
      return React.createElement('div', { 'data-testid': 'navigate', 'data-to': to });
    }

    function Link({ to, children }) {
      return React.createElement('a', { href: to }, children);
    }

    return {
      BrowserRouter,
      Routes,
      Route,
      Navigate,
      Link,
      useNavigate: () => () => {},
      useParams: () => ({}),
    };
  },
  { virtual: true }
);

function collectRoutes(node, out) {
  if (!node) return;
  if (Array.isArray(node)) {
    node.forEach((n) => collectRoutes(n, out));
    return;
  }
  if (!React.isValidElement(node)) return;

  const typeName = typeof node.type === 'function' ? node.type.displayName || node.type.name : '';
  if (typeName === 'Route') {
    out.push({ path: node.props.path, element: node.props.element });
  }

  collectRoutes(node.props?.children, out);
}

function findNavigateTargets(node, out) {
  if (!node) return;
  if (Array.isArray(node)) {
    node.forEach((n) => findNavigateTargets(n, out));
    return;
  }
  if (!React.isValidElement(node)) return;

  const typeName = typeof node.type === 'function' ? node.type.displayName || node.type.name : '';
  if (typeName === 'Navigate') {
    out.push(node.props.to);
  }

  findNavigateTargets(node.props?.children, out);
}

describe('routing and auth guard', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    apiRequest.mockReset();
  });

  test('defines the expected top-level routes', () => {
    const routes = [];
    collectRoutes(App(), routes);
    const paths = routes.map((r) => r.path).sort();
    expect(paths).toEqual(
      [
        '/',
        '/department/:dept',
        '/forgot-password',
        '/hr-dashboard',
        '/lodge-dashboard',
        '/login',
        '/signup',
        '/staff-dashboard',
      ].sort()
    );

    const lodgeRoute = routes.find((r) => r.path === '/lodge-dashboard');
    const lodgeTargets = [];
    findNavigateTargets(lodgeRoute?.element, lodgeTargets);
    expect(lodgeTargets).toContain('/staff-dashboard');
  });

  test('redirects to login when user is not authenticated', () => {
    apiRequest.mockResolvedValueOnce({ user: null });
    render(
      <AuthProvider>
        <ProtectedRoute userType="staff">
          <div>OK</div>
        </ProtectedRoute>
      </AuthProvider>
    );

    return screen.findByTestId('navigate').then((nav) => {
      expect(nav).toHaveAttribute('data-to', '/login');
    });
  });

  test('redirects to login when user type does not match', () => {
    apiRequest.mockResolvedValueOnce({ user: { name: 'Test Staff', role: 'staff', lodge: 'Tloma' } });
    render(
      <AuthProvider>
        <ProtectedRoute userType="hr">
          <div>OK</div>
        </ProtectedRoute>
      </AuthProvider>
    );

    return screen.findByTestId('navigate').then((nav) => {
      expect(nav).toHaveAttribute('data-to', '/login');
    });
  });

  test('renders children when authenticated and user type matches', () => {
    apiRequest.mockResolvedValueOnce({ user: { name: 'Test HR', department: 'HR department', role: 'hr', lodge: 'Tloma' } });
    render(
      <AuthProvider>
        <ProtectedRoute userType="hr">
          <div>OK</div>
        </ProtectedRoute>
      </AuthProvider>
    );

    return screen.findByText('OK').then((el) => {
      expect(el).toBeInTheDocument();
    });
  });
});
