# SmartScan – Google ile Giriş Kurulum Rehberi

Bu rehber, APK içinde **Google ile Giriş** özelliğini çalışır hale getirmek için
yapmanız gereken adımları anlatır. Kod tarafındaki tüm düzeltmeler tamamlandı;
aşağıdaki adımlar **yalnızca sizin yapabileceğiniz** (Google hesabınız ve GitHub
hesabınız gereken) ayarlardır.

> Neden gerekli? Android uygulamaların içindeki web görünümünde (WebView, `file://`)
> Google'ın klasik açılır pencere girişi **politika gereği engellenir**. Bu yüzden
> girişi Android'in yerel Google hesap seçicisiyle alıp Firebase'e aktarıyoruz.
> Bunun çalışması için uygulamanın **sabit bir imza anahtarıyla** imzalanması ve
> Google'da bir **Android istemcisi** tanımlanması şarttır.

---

## Adım 1 – Sabit imza anahtarı (keystore) oluşturun

Bilgisayarınızda (Java/JDK kuruluysa) bir komut penceresi açın ve şunu çalıştırın:

```
keytool -genkeypair -v -keystore smartscan-release.keystore -alias smartscan -keyalg RSA -keysize 2048 -validity 10000
```

- Size bir **parola** soracak (en az 6 karakter). Bu parolayı not edin – ileride lazım.
- Ad, soyad, kurum gibi soruları doldurabilirsiniz (boş da bırakılabilir).
- Sonunda `smartscan-release.keystore` adlı bir dosya oluşur. **Bu dosyayı kaybetmeyin.**
  (Kaybederseniz uygulamayı aynı kimlikle bir daha güncelleyemezsiniz.)

---

## Adım 2 – İmza parmak izini (SHA-1) alın

```
keytool -list -v -keystore smartscan-release.keystore -alias smartscan
```

Çıktıda **SHA1:** satırını bulun (örn. `AB:CD:12:...`). Bu değeri kopyalayın –
Adım 3'te gerekecek.

---

## Adım 3 – Google Cloud'da Android istemcisi oluşturun

1. https://console.cloud.google.com/apis/credentials adresine gidin.
2. Üstten **doğru projeyi** seçin: proje kimliği **`kinetic-mark-hkpm1`**.
3. **+ Kimlik Bilgisi Oluştur → OAuth istemci kimliği** seçin.
4. Uygulama türü: **Android**.
5. Alanları doldurun:
   - **Paket adı:** `com.smartscan.app`
   - **SHA-1 sertifika parmak izi:** Adım 2'de kopyaladığınız SHA1 değeri.
6. **Oluştur**'a tıklayın.

> Not: Girişi Firebase'e bağlayan asıl kimlik zaten **Web istemci kimliğidir** ve
> kodun içine yazılı durumda:
> `185437882699-acj669jl4oafj2su96ij7nt5rlinq78e.apps.googleusercontent.com`
> Bu Android istemcisi, Google'ın uygulamanızı tanıması için gereklidir;
> ayrıca bir yere kopyalamanıza gerek yok.

---

## Adım 4 – Firebase'de Google sağlayıcısını açın

1. https://console.firebase.google.com adresinde **kinetic-mark-hkpm1** projesini açın.
2. Sol menü: **Authentication → Sign-in method**.
3. **Google** satırını açıp **Etkin** (Enable) yapın ve kaydedin.
   (Zaten açıksa dokunmayın.)

---

## Adım 5 – GitHub'a gizli anahtarları (secrets) ekleyin

GitHub depo sayfanızda: **Settings → Secrets and variables → Actions → New repository secret**.
Aşağıdaki **4 secret**'i tek tek ekleyin:

| Secret adı          | Değeri                                                            |
|---------------------|------------------------------------------------------------------|
| `KEYSTORE_BASE64`   | keystore dosyasının Base64 metni (aşağıya bakın)                 |
| `KEYSTORE_PASSWORD` | Adım 1'de belirlediğiniz parola                                  |
| `KEY_ALIAS`         | `smartscan`                                                       |
| `KEY_PASSWORD`      | Adım 1'deki parola (ayrı bir anahtar parolası sormadıysa aynısı) |

**`KEYSTORE_BASE64` değerini üretmek için** (keystore dosyasının olduğu klasörde):

- **Windows (PowerShell):**
  ```
  [Convert]::ToBase64String([IO.File]::ReadAllBytes("smartscan-release.keystore")) > keystore-base64.txt
  ```
  Oluşan `keystore-base64.txt` dosyasını açıp **tüm içeriği** kopyalayın.

- **Mac/Linux:**
  ```
  base64 -w0 smartscan-release.keystore > keystore-base64.txt
  ```
  (Mac'te `-w0` çalışmazsa sadece `base64 smartscan-release.keystore` kullanın.)

Kopyaladığınız metni `KEYSTORE_BASE64` secret'inin değerine yapıştırın.

---

## Adım 6 – Yeni APK'yı derleyin

1. Bu depodaki güncellenen 3 dosyayı GitHub deponuza koyun (bendeki değişiklikler):
   - `index.html`
   - `public/vendor/firebase-sdk.js`
   - `.github/workflows/build.yml`
2. Değişiklikleri **push** edin (veya GitHub'da **Actions → Build APK → Run workflow**).
3. Derleme bitince **Actions** sekmesinden **SmartScan-APK** çıktısını indirin.
4. Telefona kurun ve **Google ile Giriş**'i deneyin.

---

## Sık karşılaşılan hatalar

- **"DEVELOPER_ERROR" / kod 10:** SHA-1 veya paket adı yanlış ya da Adım 3'teki
  Android istemcisi eksik. SHA-1'in, APK'yı imzalayan keystore'a ait olduğundan
  emin olun (Adım 1'de oluşturduğunuz keystore).
- **Giriş penceresi hemen kapanıyor (iptal):** Normal iptal davranışıdır; tekrar deneyin.
- **"idToken alınamadı":** Adım 3'te **Web istemci kimliği** yerine Android kimliği
  verilmiş olabilir – kodda Web kimliği zaten yazılı, bu durumda genelde
  Firebase'de Google sağlayıcısının kapalı olması (Adım 4) sebeptir.

---

Not: Yönetici (admin) ekranındaki Google girişi yalnızca web/tarayıcı sürümünde
kullanılır ve APK akışını etkilemez; bu rehber normal kullanıcı girişi içindir.
