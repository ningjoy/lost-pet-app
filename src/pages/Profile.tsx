import HomeLocationForm from '../components/HomeLocationForm';
import PageHeader from '../components/PageHeader';

export default function Profile() {
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Profile" />
      <HomeLocationForm />
    </div>
  );
}
