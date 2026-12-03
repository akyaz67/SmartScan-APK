# Hazır Değerler – Keystore sizin için oluşturuldu

Keystore'u (imza anahtarı) sizin için oluşturdum; artık kendi bilgisayarınıza
Java/JDK kurmanıza gerek yok. Rehberdeki **Adım 1 ve Adım 2 tamamlandı.**

Bu klasördeki dosyalar:
- `smartscan-release.keystore` → imza anahtarınız. **KAYBETMEYİN, kimseyle paylaşmayın.**
  (Kaybederseniz uygulamayı aynı kimlikle bir daha güncelleyemezsiniz.)
- `KEYSTORE_BASE64.txt` → GitHub'a ekleyeceğiniz Base64 metni.
- `SHA1.txt` → Google Cloud'a gireceğiniz parmak izi.

> Keystore parolasını güvenlik gereği dosyaya yazmadım; sohbet mesajında size verdim.
> Aşağıda "PAROLA" dediğim yerlere o değeri kullanın.

---

## Sırada ne var? (Rehberdeki Adım 3–6)

### Adım 3 – Google Cloud'da Android istemcisi
https://console.cloud.google.com/apis/credentials → proje **kinetic-mark-hkpm1**
→ Kimlik Bilgisi Oluştur → OAuth istemci kimliği → **Android**:
- **Paket adı:** `com.smartscan.app`
- **SHA-1:** `SHA1.txt` içindeki değer:
  `46:85:2D:97:E6:7F:F5:F8:08:74:87:84:1B:26:DB:56:F9:7E:8D:5D`

### Adım 4 – Firebase'de Google sağlayıcısı
Firebase Console → kinetic-mark-hkpm1 → Authentication → Sign-in method → **Google = Etkin**.

### Adım 5 – GitHub secrets (4 adet)
Depo → Settings → Secrets and variables → Actions → New repository secret:

| Secret adı          | Değeri                                                      |
|---------------------|------------------------------------------------------------|
| `KEYSTORE_BASE64`   | `KEYSTORE_BASE64.txt` dosyasının **tüm** içeriği           |
| `KEYSTORE_PASSWORD` | PAROLA (sohbette verdiğim)                                  |
| `KEY_ALIAS`         | `smartscan`                                                 |
| `KEY_PASSWORD`      | PAROLA (aynısı)                                             |

### Adım 6 – APK'yı derleyin
Güncellenen `index.html`, `public/vendor/firebase-sdk.js`, `.github/workflows/build.yml`
dosyalarını deponuza koyup push edin → Actions → **SmartScan-APK** çıktısını indirin.

---

Not: Bu klasörü (özellikle `smartscan-release.keystore` dosyasını) güvenli bir yerde
saklayın. İleride Play Store'a geçerseniz aynı keystore'u "yükleme anahtarı" olarak
kullanacaksınız.
