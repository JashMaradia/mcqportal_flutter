import { useState, useEffect } from 'react';
import { getAuthToken } from '../utils';
import { io } from 'socket.io-client';

let cachedPermissions: string[] | null = null;

export function usePermissions() {
  const [permissions, setPermissions] = useState<string[]>(cachedPermissions || []);
  const [loading, setLoading] = useState(!cachedPermissions);

  useEffect(() => {
    let isMounted = true;
    const fetchPerms = async () => {
      const token = getAuthToken();
      if (!token) {
        if (isMounted) setLoading(false);
        return;
      }
      try {
        const res = await fetch('/api/admin/me/permissions', {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (res.ok) {
          const perms = await res.json();
          if (Array.isArray(perms)) {
            cachedPermissions = perms;
            if (isMounted) setPermissions(perms);
          }
        }
      } catch (e) {
        console.error('Failed to fetch permissions');
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchPerms();

    // Socket for real-time updates
    const socket = io({
      auth: { token: getAuthToken() }
    });

    socket.on('permissions_updated', (newPerms: string[]) => {
      if (Array.isArray(newPerms)) {
        cachedPermissions = newPerms;
        if (isMounted) setPermissions(newPerms);
      }
    });

    return () => {
      isMounted = false;
      socket.disconnect();
    };
  }, []);

  return {
    permissions,
    loading,
    has: (permission: string) => {
      return permissions.includes(permission);
    },
  };
}

