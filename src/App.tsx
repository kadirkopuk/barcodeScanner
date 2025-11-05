import { useState, useEffect } from "react";
import { useZxing } from "react-zxing";
import "./App.css";

interface ScanHistoryItem {
  id: string;
  text: string;
  timestamp: Date;
  type: string;
}

function App() {
  const [scanResult, setScanResult] = useState<string>("");
  const [scanHistory, setScanHistory] = useState<ScanHistoryItem[]>([]);
  const [isScanning, setIsScanning] = useState<boolean>(false); // Başlangıçta kapalı
  const [isCameraActive, setIsCameraActive] = useState<boolean>(false); // Kamera durumu
  const [lastScanTime, setLastScanTime] = useState<number>(0);
  const [copySuccess, setCopySuccess] = useState<boolean>(false);

  const { ref, torch } = useZxing({
    onDecodeResult(result) {
      const now = Date.now();
      // Aynı kodu çok hızlı okumayı önle (500ms cooldown)
      if (now - lastScanTime > 500) {
        const resultText = result.getText();
        setScanResult(resultText);
        setLastScanTime(now);

        // Tarama geçmişine ekle
        const newScanItem: ScanHistoryItem = {
          id: Date.now().toString(),
          text: resultText,
          timestamp: new Date(),
          type: detectCodeType(resultText),
        };

        setScanHistory((prev) => [newScanItem, ...prev.slice(0, 9)]); // Son 10 tarama

        // Başarı sesi çal (varsa)
        playSuccessSound();

        // Vibrasyon (mobil cihazlarda)
        if (navigator.vibrate) {
          navigator.vibrate([200, 100, 200]); // Çift titreşim
        }

        // Başarılı tarama sonrası kamerayı kapat
        setTimeout(() => {
          setIsScanning(false);
          setIsCameraActive(false);
        }, 1000); // 1 saniye bekle ki kullanıcı sonucu görebilsin
      }
    },
    onDecodeError(error) {
      console.error("Decode error:", error);
    },
    onError(error) {
      console.error("Error:", error);
    },
    constraints:
      isScanning && isCameraActive
        ? {
            video: {
              facingMode: "environment",
              width: { ideal: 720 },
              height: { ideal: 720 },
            },
            audio: false,
          }
        : undefined, // Kamera kapalıysa constraints undefined
    timeBetweenDecodingAttempts: 300,
  });

  // Local storage'dan geçmişi yükle
  useEffect(() => {
    const savedHistory = localStorage.getItem("scanHistory");
    if (savedHistory) {
      try {
        const parsed = JSON.parse(savedHistory);
        setScanHistory(
          parsed.map((item: Partial<ScanHistoryItem>) => ({
            id: item.id || "",
            text: item.text || "",
            timestamp: new Date(item.timestamp || Date.now()),
            type: item.type || "Metin",
          }))
        );
      } catch (error) {
        console.error("Geçmiş yüklenirken hata:", error);
      }
    }
  }, []);

  // Geçmişi local storage'a kaydet
  useEffect(() => {
    if (scanHistory.length > 0) {
      localStorage.setItem("scanHistory", JSON.stringify(scanHistory));
    }
  }, [scanHistory]);

  const detectCodeType = (text: string): string => {
    if (text.startsWith("http://") || text.startsWith("https://")) {
      return "URL";
    } else if (text.includes("@") && text.includes(".")) {
      return "Email";
    } else if (text.startsWith("tel:")) {
      return "Telefon";
    } else if (text.startsWith("wifi:")) {
      return "WiFi";
    } else if (text.match(/^\d+$/)) {
      return "Sayı";
    } else {
      return "Metin";
    }
  };

  const playSuccessSound = () => {
    try {
      const AudioContextClass =
        window.AudioContext ||
        (window as typeof window & { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const audioContext = new AudioContextClass();

      // İlk nota (yüksek ses)
      const oscillator1 = audioContext.createOscillator();
      const gainNode1 = audioContext.createGain();

      oscillator1.connect(gainNode1);
      gainNode1.connect(audioContext.destination);

      oscillator1.frequency.setValueAtTime(800, audioContext.currentTime);
      gainNode1.gain.setValueAtTime(0.5, audioContext.currentTime); // Daha yüksek ses
      gainNode1.gain.exponentialRampToValueAtTime(
        0.01,
        audioContext.currentTime + 0.15
      );

      oscillator1.start(audioContext.currentTime);
      oscillator1.stop(audioContext.currentTime + 0.15);

      // İkinci nota (daha yüksek tonla)
      const oscillator2 = audioContext.createOscillator();
      const gainNode2 = audioContext.createGain();

      oscillator2.connect(gainNode2);
      gainNode2.connect(audioContext.destination);

      oscillator2.frequency.setValueAtTime(
        1200,
        audioContext.currentTime + 0.1
      );
      gainNode2.gain.setValueAtTime(0.4, audioContext.currentTime + 0.1);
      gainNode2.gain.exponentialRampToValueAtTime(
        0.01,
        audioContext.currentTime + 0.25
      );

      oscillator2.start(audioContext.currentTime + 0.1);
      oscillator2.stop(audioContext.currentTime + 0.25);
    } catch (error) {
      console.log("Ses çalınamadı:", error);
      // Fallback - basit beep sesi
      try {
        const audio = new Audio(
          "data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj"
        );
        audio.volume = 0.3;
        audio.play();
      } catch (fallbackError) {
        console.log("Fallback ses de çalınamadı:", fallbackError);
      }
    }
  };

  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    } catch (error) {
      console.error("Kopyalama hatası:", error);
      // Fallback yöntemi
      const textArea = document.createElement("textarea");
      textArea.value = text;
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand("copy");
      document.body.removeChild(textArea);
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    }
  };

  const clearHistory = () => {
    setScanHistory([]);
    localStorage.removeItem("scanHistory");
  };

  const handleAction = (text: string) => {
    if (text.startsWith("http://") || text.startsWith("https://")) {
      window.open(text, "_blank");
    } else if (text.includes("@") && text.includes(".")) {
      window.open(`mailto:${text}`);
    } else if (text.startsWith("tel:")) {
      window.open(text);
    }
  };

  const handleScanToggle = () => {
    if (!isScanning && !isCameraActive) {
      // Kamerayı aç ve taramaya başla
      setIsCameraActive(true);
      setIsScanning(true);
    } else {
      // Kamerayı kapat ve taramayı durdur
      setIsScanning(false);
      setIsCameraActive(false);
    }
  };

  const formatTime = (date: Date) => {
    return date.toLocaleTimeString("tr-TR", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  };

  return (
    <div className="app-container">
      <div className="app-header">
        <h1 className="app-title">📱 QR Scanner</h1>
        <p className="app-subtitle">QR kod ve barkod tarayıcısı</p>
      </div>

      <div className="scanner-container">
        {isCameraActive ? (
          <video
            ref={ref}
            className="scanner-video"
            style={{
              filter: isScanning ? "none" : "grayscale(100%)",
              opacity: isScanning ? 1 : 0.6,
            }}
          />
        ) : (
          <div className="scanner-placeholder">
            <div className="placeholder-icon">📷</div>
            <div className="placeholder-text">
              Tarama yapmak için başlat butonuna basın
            </div>
          </div>
        )}

        <div
          className={`status-indicator ${
            isScanning && isCameraActive
              ? "status-scanning"
              : isCameraActive
              ? "status-ready"
              : "status-off"
          }`}
        >
          {isScanning && isCameraActive ? (
            <>
              <div className="loading"></div>
              Taranıyor...
            </>
          ) : isCameraActive ? (
            <>⏸️ Hazır</>
          ) : (
            <>📷 Kamera Kapalı</>
          )}
        </div>
      </div>

      <div className="controls">
        <button className="btn btn-primary" onClick={handleScanToggle}>
          {isScanning && isCameraActive
            ? "⏹️ Durdur"
            : !isCameraActive
            ? "📷 Tarama Başlat"
            : "▶️ Devam Et"}
        </button>

        {torch.isAvailable && isCameraActive && (
          <button
            className="btn btn-secondary"
            onClick={() => (torch.isOn ? torch.off() : torch.on())}
          >
            {torch.isOn ? "🔦 Işığı Kapat" : "💡 Işığı Aç"}
          </button>
        )}
      </div>

      <div className={`result-container ${scanResult ? "has-result" : ""}`}>
        <div className="result-label">
          {scanResult
            ? `📋 Son Tarama (${detectCodeType(scanResult)})`
            : "📱 Henüz tarama yapılmadı"}
        </div>
        <div className={`result-text ${!scanResult ? "empty" : ""}`}>
          {scanResult || "QR kod veya barkodu kameranın önüne getirin..."}
        </div>

        {scanResult && (
          <div
            className="controls"
            style={{ marginTop: "1rem", marginBottom: 0 }}
          >
            <button
              className={`btn ${copySuccess ? "btn-success" : "btn-primary"}`}
              onClick={() => copyToClipboard(scanResult)}
            >
              {copySuccess ? "✅ Kopyalandı!" : "📋 Kopyala"}
            </button>

            {(scanResult.startsWith("http") ||
              scanResult.includes("@") ||
              scanResult.startsWith("tel:")) && (
              <button
                className="btn btn-secondary"
                onClick={() => handleAction(scanResult)}
              >
                🔗 Aç
              </button>
            )}
          </div>
        )}
      </div>

      {scanHistory.length > 0 && (
        <div className="history-container">
          <div className="history-title">
            📜 Tarama Geçmişi
            <button
              className="btn btn-secondary"
              style={{
                marginLeft: "auto",
                padding: "6px 12px",
                fontSize: "0.8rem",
              }}
              onClick={clearHistory}
            >
              🗑️ Temizle
            </button>
          </div>

          <div className="history-list">
            {scanHistory.map((item) => (
              <div key={item.id} className="history-item">
                <div className="history-type">{item.type}</div>
                <div className="history-text">{item.text}</div>
                <div className="history-meta">
                  <div className="history-time">
                    {formatTime(item.timestamp)}
                  </div>
                  <button
                    className="btn btn-secondary"
                    style={{
                      padding: "4px 8px",
                      fontSize: "0.7rem",
                      minWidth: "auto",
                      maxWidth: "30px",
                    }}
                    onClick={() => copyToClipboard(item.text)}
                  >
                    📋
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
