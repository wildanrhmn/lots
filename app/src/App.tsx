import { Route, Routes, useLocation } from 'react-router-dom';
import { Nav } from './components/Nav';
import { Landing } from './pages/Landing';
import { NewDraw } from './pages/NewDraw';
import { DrawPage } from './pages/DrawPage';
import { Draws } from './pages/Draws';
import { Developers } from './pages/Developers';

export function App() {
  // the landing hero carries its own wordmark and links
  const bare = useLocation().pathname === '/';
  return (
    <>
      {!bare && <Nav />}
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/new" element={<NewDraw />} />
        <Route path="/d/:id" element={<DrawPage />} />
        <Route path="/draws" element={<Draws />} />
        <Route path="/developers" element={<Developers />} />
      </Routes>
    </>
  );
}
