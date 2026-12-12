import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { Layout } from './Layout';
import { Dashboard } from '../features/dashboard/Dashboard';
import { UpdatePrompt } from './UpdatePrompt';

// Heavier modules are lazy-loaded for a fast first paint.
const Nutrition = lazy(() => import('../features/nutrition/Nutrition'));
const Gym = lazy(() => import('../features/gym/Gym'));
const Activities = lazy(() => import('../features/activities/Activities'));
const CalendarPage = lazy(() => import('../features/calendar/CalendarPage'));
const Insights = lazy(() => import('../features/insights/Insights'));
const Settings = lazy(() => import('../features/profile/Settings'));
const Body = lazy(() => import('../features/profile/Body'));

const Fallback = () => <div className="py-10 text-center text-white/70">Loading…</div>;

export function App() {
  return (
    <>
      <Suspense fallback={<Fallback />}>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Dashboard />} />
            <Route path="food" element={<Nutrition />} />
            <Route path="gym" element={<Gym />} />
            <Route path="activity" element={<Activities />} />
            <Route path="calendar" element={<CalendarPage />} />
            <Route path="insights" element={<Insights />} />
            <Route path="body" element={<Body />} />
            <Route path="settings" element={<Settings />} />
            <Route path="*" element={<Dashboard />} />
          </Route>
        </Routes>
      </Suspense>
      <UpdatePrompt />
    </>
  );
}
