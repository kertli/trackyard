import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { SessionStore } from './core/session';

const signedIn: CanActivateFn = () =>
  inject(SessionStore).session() ? true : inject(Router).parseUrl('/login');

export const routes: Routes = [
  {
    path: 'login',
    title: 'Sign in · Trackyard',
    loadComponent: () => import('./features/login').then((m) => m.LoginPage),
  },
  {
    path: '',
    canActivateChild: [signedIn],
    children: [
      {
        path: '',
        title: 'My work · Trackyard',
        loadComponent: () => import('./features/dashboard').then((m) => m.DashboardPage),
      },
      {
        path: 'search',
        title: 'Issues · Trackyard',
        loadComponent: () => import('./features/search').then((m) => m.SearchPageComponent),
      },
      {
        path: 'issue/:key',
        loadComponent: () => import('./features/issue').then((m) => m.IssuePage),
      },
      {
        path: 'boards',
        title: 'Boards · Trackyard',
        loadComponent: () => import('./features/boards').then((m) => m.BoardsPage),
      },
      {
        path: 'board/:id',
        title: 'Board · Trackyard',
        loadComponent: () => import('./features/board').then((m) => m.BoardPage),
      },
      {
        path: 'timesheet',
        title: 'Timesheet · Trackyard',
        loadComponent: () => import('./features/timesheet').then((m) => m.TimesheetPage),
      },
      {
        path: 'projects',
        title: 'Projects · Trackyard',
        loadComponent: () => import('./features/projects').then((m) => m.ProjectsPage),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
