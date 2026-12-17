import { BrowserRouter, Route, Routes } from 'react-router-dom';
import AuthProvider from './components/AuthProvider';
import Layout from './components/Layout';
import MapTest from './components/MapTest';
import ProtectedRoute from './components/ProtectedRoute';
import Alerts from './pages/Alerts';
import EditPet from './pages/EditPet';
import Feed from './pages/Feed';
import MyPets from './pages/MyPets';
import NewPet from './pages/NewPet';
import Pet from './pages/Pet';
import Profile from './pages/Profile';
import Report from './pages/Report';
import Settings from './pages/Settings';
import SignIn from './pages/SignIn';
import SignUp from './pages/SignUp';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route element={<ProtectedRoute />}>
            <Route element={<Layout />}>
              <Route path="/" element={<Feed />} />
              <Route path="/my-pets" element={<MyPets />} />
              <Route path="/my-pets/new" element={<NewPet />} />
              <Route path="/my-pets/:id/edit" element={<EditPet />} />
              <Route path="/pets/:id" element={<Pet />} />
              <Route path="/report" element={<Report />} />
              <Route path="/reports/:id" element={<Report />} />
              <Route path="/profile" element={<Profile />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/alerts" element={<Alerts />} />
            </Route>
          </Route>
          <Route path="/sign-in" element={<SignIn />} />
          <Route path="/sign-up" element={<SignUp />} />
          <Route path="/map-test" element={<MapTest />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
