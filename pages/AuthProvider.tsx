'use client';

import { loginState } from '@/state';
import axios from 'axios';
import { useRouter } from 'next/router';
import { useEffect, useRef } from 'react';
import { useRecoilState } from 'recoil';

const PUBLIC_PATHS = new Set(['/login', '/welcome', '/forgot-password']);
const RECHECK_MS = 60_000;

export default function AuthProvider({
  loading,
  setLoading,
}: {
  loading: boolean;
  setLoading: React.Dispatch<React.SetStateAction<boolean>>;
}) {
  const [, setLogin] = useRecoilState(loginState);
  const Router = useRouter();
  const checkedRef = useRef(false);
  const lastCheckRef = useRef(0);
  const inflightRef = useRef<Promise<void> | null>(null);

  useEffect(() => {
    const path = Router.pathname;
    const publicPath = PUBLIC_PATHS.has(path);

    if (publicPath) {
      setLoading(false);
      return;
    }

    const applyLoggedOut = (destination: '/welcome' | '/login') => {
      checkedRef.current = false;
      lastCheckRef.current = 0;
      setLogin({
        userId: 1,
        username: '',
        displayname: '',
        thumbnail: '',
        isFirstLogin: true,
        canMakeWorkspace: false,
        workspaces: [],
        isOwner: false,
        hasPassword: false,
        discordUser: null,
        googleUser: null,
      });
      Router.push(destination);
      setLoading(false);
    };

    const checkLogin = async (background = false) => {
      try {
        const req = await axios.get('/api/@me');

        setLogin({
          ...req.data.user,
          workspaces: req.data.workspaces || [],
        });
        checkedRef.current = true;
        lastCheckRef.current = Date.now();
        if (!background) setLoading(false);
      } catch (err: any) {
        const error = err.response?.data?.error;
        const status = err.response?.status;

        if (error === 'Workspace not setup') {
          applyLoggedOut('/welcome');
          return;
        }

        if (error === 'Not logged in' || status === 401) {
          applyLoggedOut('/login');
          return;
        }

        console.error('Login check error:', err.response?.data ?? err);
        if (!background) setLoading(false);
      }
    };

    const runCheck = (background = false) => {
      if (inflightRef.current) return inflightRef.current;
      inflightRef.current = checkLogin(background).finally(() => {
        inflightRef.current = null;
      });
      return inflightRef.current;
    };

    const stale = Date.now() - lastCheckRef.current > RECHECK_MS;
    if (!checkedRef.current) {
      void runCheck(false);
      return;
    }

    setLoading(false);
    if (stale) void runCheck(true);
  }, [Router, Router.pathname, setLoading, setLogin]);

  useEffect(() => {
    const onFocus = () => {
      if (PUBLIC_PATHS.has(Router.pathname)) return;
      if (!checkedRef.current) return;
      if (Date.now() - lastCheckRef.current < RECHECK_MS) return;
      if (inflightRef.current) return;

      inflightRef.current = axios
        .get('/api/@me')
        .then((req) => {
          setLogin({
            ...req.data.user,
            workspaces: req.data.workspaces || [],
          });
          lastCheckRef.current = Date.now();
        })
        .catch((err: any) => {
          const error = err.response?.data?.error;
          const status = err.response?.status;
          if (error === 'Not logged in' || status === 401) {
            checkedRef.current = false;
            lastCheckRef.current = 0;
            Router.push('/login');
          }
        })
        .finally(() => {
          inflightRef.current = null;
        });
    };

    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [Router, setLogin]);

  return null;
}
