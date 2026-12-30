import { HelpMeOut } from '@/components/HelpMeOut';
import { Room } from '@/components/Room';
import { RoomSelector } from '@/components/RoomSelector';
import { useLocation, useNavigate, useParams } from 'react-router-dom';


import { useTranslation } from '@/contexts/TranslationContext';
import { useSound } from '@/contexts/SoundContext';

const Index = () => {
  const { t } = useTranslation();
  const { roomId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { startRoomSounds } = useSound();

  const handleSelectRoom = (roomId: string) => {
    // Start ambience synchronously inside the click gesture: starting
    // from a React effect after navigation can lose the browser's
    // user-activation, so play() gets blocked until a slider drag.
    startRoomSounds(roomId);
    // Preserve current search params when navigating to room
    const currentSearch = location.search;
    navigate(`/room/${roomId}${currentSearch}`);
  };

  const handleBackToRooms = () => {
    // Extract search params from current URL to restore them
    const urlParams = new URLSearchParams(location.search);
    const page = urlParams.get('page');
    const filter = urlParams.get('filter');

    let backUrl = '/';
    const params = new URLSearchParams();
    if (page) params.set('page', page);
    if (filter) params.set('filter', filter);

    if (params.toString()) {
      backUrl += `?${params.toString()}`;
    }

    navigate(backUrl);
  };

  console.log('Current roomId from URL:', roomId);
  console.log('Should show Room component:', !!roomId);

  if (roomId) {
    console.log('Rendering Room component with ID:', roomId);
    return (
      <Room roomId={roomId} onBack={handleBackToRooms} />
    );
  }

  return (
    <div className="min-h-screen p-1.5 sm:p-4 space-y-4 sm:space-y-6">
      <RoomSelector onSelectRoom={handleSelectRoom} />
      <HelpMeOut />
    </div>
  );
};

export default Index;