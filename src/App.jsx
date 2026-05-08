import React, { useState, useMemo, useEffect } from 'react';
import { Plus, Trash2, AlertCircle, CheckCircle, Copy, Share2 } from 'lucide-react';

// 이미지에서 추출한 초기 팀 데이터
const defaultTeamsJSON = [
  { id: 'A', name: 'A조', members: '강현웅, 이수아 (울산)', contentScore: 0, presentationScore: 0, memo: '' },
  { id: 'B', name: 'B조', members: '이현서, LI, DI (안산)', contentScore: 0, presentationScore: 0, memo: '' },
  { id: 'C', name: 'C조', members: '양승태 (증평)', contentScore: 0, presentationScore: 0, memo: '' },
  { id: 'D', name: 'D조', members: '박근섭, 박재형, Ye (안산)', contentScore: 0, presentationScore: 0, memo: '' },
  { id: 'E', name: 'E조', members: '이정민, 이동성 (청주)', contentScore: 0, presentationScore: 0, memo: '' },
  { id: 'F', name: 'F조', members: '박성균 (정선)', contentScore: 0, presentationScore: 0, memo: '' },
  { id: 'G', name: 'G조', members: '임형택, 박종훈 (부천)', contentScore: 0, presentationScore: 0, memo: '' },
  { id: 'H', name: 'H조', members: '조승우, 유예림 (천안)', contentScore: 0, presentationScore: 0, memo: '' },
  { id: 'I', name: 'I조', members: '조현민 (화성)', contentScore: 0, presentationScore: 0, memo: '' },
  { id: 'J', name: 'J조', members: '이찬영 (부천)', contentScore: 0, presentationScore: 0, memo: '' },
  { id: 'K', name: 'K조', members: '차화성 (계룡)', contentScore: 0, presentationScore: 0, memo: '' }
];

// --- 압축 헬퍼 함수 ---
const compressData = async (text) => {
  try {
    const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
    const buffer = await new Response(stream).arrayBuffer();
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  } catch (e) {
    return "";
  }
};

const decompressData = async (base64) => {
  try {
    let str = base64.replace(/-/g, '+').replace(/_/g, '/');
    while (str.length % 4) str += '=';
    const binary = atob(str);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    return await new Response(stream).text();
  } catch (e) {
    return null;
  }
};

const STORAGE_KEY = 'peerReviewAppState';

export default function App() {
  // localStorage 초기화
  const [teams, setTeams] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return parsed.teams || parsed; // 이전 배열 형식 호환성 유지
      }
    } catch (e) { console.error('localStorage 파싱 에러', e); }
    return defaultTeamsJSON;
  });

  const [maxScoreLimit, setMaxScoreLimit] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.maxScoreLimit) return parsed.maxScoreLimit;
      }
    } catch (e) {}
    return 25;
  });

  const [isLoaded, setIsLoaded] = useState(false);
  const [newTeamName, setNewTeamName] = useState('');
  const [teamToDelete, setTeamToDelete] = useState(null);
  const [toastMessage, setToastMessage] = useState('');

  // 마운트 시 Hash 데이터가 있다면 덮어쓰기 (공유 링크 우선)
  useEffect(() => {
    const loadHashFallback = async () => {
      const hash = window.location.hash.slice(1);
      if (hash) {
        const decoded = await decompressData(hash);
        if (decoded) {
          try {
            const parsed = JSON.parse(decoded);
            if (Array.isArray(parsed)) {
              setTeams(parsed);
            } else {
              if (parsed.teams) setTeams(parsed.teams);
              if (parsed.maxScoreLimit) setMaxScoreLimit(parsed.maxScoreLimit);
            }
          } catch(e) {}
        }
      }
      setIsLoaded(true);
    };
    loadHashFallback();
  }, []);

  // 상태 변경 시 동기화 (localStorage 및 URL Hash 저장)
  useEffect(() => {
    if (!isLoaded) return;
    
    const syncData = async () => {
      try {
        const stateObj = { teams, maxScoreLimit };
        const stateStr = JSON.stringify(stateObj);
        
        // 1. LocalStorage 저장
        localStorage.setItem(STORAGE_KEY, stateStr);

        // 2. Hash에 압축 저장 (공유 목적)
        const compressedHash = await compressData(stateStr);
        if (compressedHash) window.history.replaceState(null, '', `#${compressedHash}`);
      } catch (e) {
        console.error('Data sync error', e);
      }
    };
    
    syncData();
  }, [teams, maxScoreLimit, isLoaded]);

  // --- 비즈니스 로직 ---
  const totalContentScore = useMemo(() => teams.reduce((sum, t) => sum + t.contentScore, 0), [teams]);
  const totalPresentationScore = useMemo(() => teams.reduce((sum, t) => sum + t.presentationScore, 0), [teams]);

  const isContentValid = totalContentScore <= maxScoreLimit;
  const isPresentationValid = totalPresentationScore <= maxScoreLimit;
  const isAllScored = teams.every(t => t.contentScore > 0 && t.presentationScore > 0);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  const handleAddTeam = (e) => {
    e.preventDefault();
    if (!newTeamName.trim()) return;
    setTeams([...teams, { 
      id: Date.now().toString(), 
      name: newTeamName.trim(), 
      members: '', contentScore: 0, presentationScore: 0, memo: ''
    }]);
    setNewTeamName('');
  };

  const executeRemoveTeam = () => {
    if (teamToDelete) {
      setTeams(teams.filter(team => team.id !== teamToDelete));
      setTeamToDelete(null);
    }
  };

  const cancelRemoveTeam = () => setTeamToDelete(null);

  const handleScoreChange = (id, category, score) => {
    setTeams(teams.map(team => team.id === id ? { ...team, [category]: score } : team));
  };

  const handleNameChange = (id, newName) => {
    setTeams(teams.map(team => team.id === id ? { ...team, name: newName } : team));
  };

  const handleMemoChange = (id, memo) => {
    setTeams(teams.map(team => team.id === id ? { ...team, memo: memo } : team));
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(window.location.href).then(() => {
      showToast('현재 상태가 포함된 링크가 복사되었습니다!');
    }).catch(() => showToast('링크 복사에 실패했습니다.'));
  };

  const handleCopyResults = () => {
    const resultText = teams.map(t => {
      let text = `[${t.name}] 내용구성: ${t.contentScore}점, 발표 준비: ${t.presentationScore}점`;
      if (t.memo.trim()) text += `\n  ㄴ 메모: ${t.memo}`;
      return text;
    }).join('\n\n');
    
    const summary = `\n\n=== 총점 요약 ===\n- 내용구성: ${totalContentScore}/${maxScoreLimit}점\n- 발표 준비: ${totalPresentationScore}/${maxScoreLimit}점`;
    
    document.execCommand('copy'); 
    navigator.clipboard.writeText(resultText + summary).then(() => {
      showToast('평가 결과 텍스트가 클립보드에 복사되었습니다.');
    });
  };

  const ScoreSelector = ({ value, onChange }) => (
    <div className="flex gap-1 shrink-0">
      {[1, 2, 3, 4, 5].map((score) => (
        <button
          key={score}
          onClick={() => onChange(value === score ? 0 : score)}
          className={`w-8 h-8 rounded-full text-sm font-medium transition-colors ${
            value === score ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
          }`}
        >
          {score}
        </button>
      ))}
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-8 font-sans pb-24">
      <div className="max-w-4xl mx-auto space-y-6">
        
        {/* 헤더 및 설정 영역 */}
        <div className="bg-white rounded-2xl shadow-sm p-6 space-y-4">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">동료 평가 (Peer Review)</h1>
              <p className="text-gray-500 mt-1">각 조의 내용구성과 발표 준비를 평가하고 메모를 남기세요.</p>
            </div>
            <div className="flex flex-col items-end gap-2 shrink-0 w-full md:w-auto">
              <button
                onClick={handleCopyLink}
                className="flex items-center gap-2 text-sm text-blue-600 hover:text-blue-800 font-semibold px-3 py-1.5 bg-blue-50 rounded-lg transition-colors"
              >
                <Share2 size={16} />
                진행 상황 링크 복사 (저장)
              </button>
              <div className="flex items-center gap-3 bg-gray-100 p-2 rounded-lg w-full md:w-auto justify-end">
                <label className="text-sm font-medium text-gray-700">범주별 제한 점수:</label>
                <input 
                  type="number" 
                  value={maxScoreLimit}
                  onChange={(e) => setMaxScoreLimit(Number(e.target.value) || 0)}
                  className="w-16 px-2 py-1 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-right bg-white"
                  min="1"
                />
                <span className="text-sm text-gray-700">점</span>
              </div>
            </div>
          </div>
        </div>

        {/* 요약 대시보드 (Sticky) */}
        <div className="sticky top-4 z-10 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className={`p-4 rounded-xl shadow-sm border-2 transition-colors flex items-center justify-between ${isContentValid ? 'bg-white border-transparent' : 'bg-red-50 border-red-300 text-red-900'}`}>
            <div>
              <h3 className="font-semibold text-gray-700">내용구성 총점</h3>
              <p className="text-sm opacity-80">제한: {maxScoreLimit}점</p>
            </div>
            <div className="flex items-center gap-2">
              <span className={`text-3xl font-bold ${isContentValid ? 'text-blue-600' : 'text-red-600'}`}>{totalContentScore}</span>
              {!isContentValid && <AlertCircle className="text-red-500" size={24} />}
            </div>
          </div>
          <div className={`p-4 rounded-xl shadow-sm border-2 transition-colors flex items-center justify-between ${isPresentationValid ? 'bg-white border-transparent' : 'bg-red-50 border-red-300 text-red-900'}`}>
            <div>
              <h3 className="font-semibold text-gray-700">발표 준비 총점</h3>
              <p className="text-sm opacity-80">제한: {maxScoreLimit}점</p>
            </div>
            <div className="flex items-center gap-2">
              <span className={`text-3xl font-bold ${isPresentationValid ? 'text-green-600' : 'text-red-600'}`}>{totalPresentationScore}</span>
              {!isPresentationValid && <AlertCircle className="text-red-500" size={24} />}
            </div>
          </div>
        </div>

        {/* 평가 리스트 */}
        <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
          <div className="divide-y divide-gray-100">
            {teams.length === 0 ? (
              <div className="p-8 text-center text-gray-500">평가할 팀이 없습니다. 팀을 추가해주세요.</div>
            ) : (
              teams.map((team) => (
                <div key={team.id} className="p-4 sm:p-6 flex flex-col gap-4 hover:bg-gray-50/50 transition-colors">
                  <div className="flex items-start justify-between w-full">
                    <div className="flex flex-col gap-1 w-full max-w-sm">
                      <input
                        type="text"
                        value={team.name}
                        onChange={(e) => handleNameChange(team.id, e.target.value)}
                        className="text-lg font-bold text-gray-800 bg-transparent border border-transparent hover:border-gray-200 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 rounded px-1 -ml-1 outline-none transition-all"
                        placeholder="조 이름"
                      />
                      {team.members && <span className="text-sm text-gray-500 px-1">{team.members}</span>}
                    </div>
                    <button
                      onClick={() => setTeamToDelete(team.id)}
                      className="text-gray-400 hover:text-red-500 transition-colors p-2 rounded-full hover:bg-red-50 shrink-0"
                      title="팀 삭제"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-4 sm:gap-8 w-full">
                    <div className="flex items-center justify-between sm:justify-start gap-4">
                      <span className="text-sm font-medium text-gray-600 w-20">내용구성</span>
                      <ScoreSelector value={team.contentScore} onChange={(score) => handleScoreChange(team.id, 'contentScore', score)} />
                    </div>
                    <div className="flex items-center justify-between sm:justify-start gap-4">
                      <span className="text-sm font-medium text-gray-600 w-20">발표 준비</span>
                      <ScoreSelector value={team.presentationScore} onChange={(score) => handleScoreChange(team.id, 'presentationScore', score)} />
                    </div>
                  </div>
                  <textarea
                    value={team.memo}
                    onChange={(e) => handleMemoChange(team.id, e.target.value)}
                    placeholder={`${team.name}에 대한 코멘트나 메모를 남겨주세요...`}
                    className="w-full mt-2 p-3 text-sm text-gray-700 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all resize-y min-h-[60px]"
                  />
                </div>
              ))
            )}
          </div>
        </div>

        {/* 팀 추가 폼 */}
        <div className="bg-white rounded-2xl shadow-sm p-4 sm:p-6">
          <form onSubmit={handleAddTeam} className="flex gap-2">
            <input
              type="text"
              value={newTeamName}
              onChange={(e) => setNewTeamName(e.target.value)}
              placeholder="새로운 조 이름 입력"
              className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button type="submit" className="px-4 py-2 bg-gray-900 text-white rounded-lg hover:bg-gray-800 flex items-center gap-2 shrink-0 transition-colors">
              <Plus size={18} />
              <span className="hidden sm:inline">팀 추가</span>
            </button>
          </form>
        </div>

        {/* 복사 버튼 */}
        <div className="flex justify-end pt-4">
          <button
            onClick={handleCopyResults}
            disabled={!isContentValid || !isPresentationValid || !isAllScored}
            className={`px-6 py-3 rounded-xl font-semibold flex items-center gap-2 transition-colors ${
              isContentValid && isPresentationValid && isAllScored ? 'bg-gray-900 text-white hover:bg-gray-800 shadow-md' : 'bg-gray-200 text-gray-400 cursor-not-allowed'
            }`}
          >
            {isContentValid && isPresentationValid && isAllScored ? <Copy size={20} /> : <AlertCircle size={20} />}
            평가 결과 텍스트 복사하기
          </button>
        </div>
        {(!isContentValid || !isPresentationValid) && <p className="text-right text-red-500 text-sm mt-2">* 제한 점수를 초과하여 결과를 복사할 수 없습니다.</p>}
        {(isContentValid && isPresentationValid && !isAllScored) && <p className="text-right text-orange-500 text-sm mt-2">* 아직 평가하지 않은 항목이 있습니다.</p>}
      </div>

      {/* 삭제 확인 모달 */}
      {teamToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
          <dialog open className="bg-white rounded-2xl shadow-xl p-6 max-w-sm w-full mx-auto m-0 relative border-0">
            <h3 className="text-lg font-bold text-gray-900 mb-2">팀 삭제 확인</h3>
            <p className="text-gray-600 mb-6">정말로 <span className="font-bold text-gray-900">{teams.find(t => t.id === teamToDelete)?.name}</span>을(를) 삭제하시겠습니까?</p>
            <div className="flex justify-end gap-3">
              <button onClick={cancelRemoveTeam} className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors">취소</button>
              <button onClick={executeRemoveTeam} className="px-4 py-2 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors flex items-center gap-2"><Trash2 size={16} />삭제</button>
            </div>
          </dialog>
        </div>
      )}

      {/* 커스텀 토스트 알림 */}
      {toastMessage && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 px-5 py-3 bg-gray-900 text-white rounded-xl shadow-lg z-[100] text-sm flex items-center gap-2 animate-fade-in transition-opacity">
          <CheckCircle size={18} className="text-green-400" />
          {toastMessage}
        </div>
      )}
    </div>
  );
}