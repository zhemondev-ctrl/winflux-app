package space.trendflux.winflux.agent

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import space.trendflux.winflux.core.SessionStore
import space.trendflux.winflux.core.Tokens

/**
 * Keeps the session on the phone, encrypted with a key that lives in the Android Keystore and
 * cannot be copied off the device. The PIN itself is never stored. Backups are switched off in the
 * manifest, and a value that cannot be decrypted is thrown away, which simply signs the person out.
 */
class SecureSessionStore(context: Context) : SessionStore {
    private val prefs = context.applicationContext.getSharedPreferences("winflux_session", Context.MODE_PRIVATE)
    @Volatile private var cached: Tokens? = null
    @Volatile private var read = false

    private fun key(): SecretKey {
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (store.getKey(ALIAS, null) as? SecretKey)?.let { return it }
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        generator.init(
            KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build(),
        )
        return generator.generateKey()
    }

    @Synchronized override fun load(): Tokens? {
        if (read) return cached
        cached = runCatching {
            val saved = prefs.getString(FIELD, null) ?: return@runCatching null
            val (iv, sealed) = saved.split(":").map { Base64.decode(it, Base64.NO_WRAP) }
            val cipher = Cipher.getInstance(MODE).apply { init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, iv)) }
            val (access, refresh) = cipher.doFinal(sealed).toString(Charsets.UTF_8).split("\n")
            Tokens(access, refresh)
        }.getOrElse {
            prefs.edit().remove(FIELD).apply()
            null
        }
        read = true
        return cached
    }

    @Synchronized override fun save(tokens: Tokens) {
        val cipher = Cipher.getInstance(MODE).apply { init(Cipher.ENCRYPT_MODE, key()) }
        val sealed = cipher.doFinal("${tokens.accessToken}\n${tokens.refreshToken}".toByteArray(Charsets.UTF_8))
        val text = Base64.encodeToString(cipher.iv, Base64.NO_WRAP) + ":" + Base64.encodeToString(sealed, Base64.NO_WRAP)
        prefs.edit().putString(FIELD, text).apply()
        cached = tokens
        read = true
    }

    @Synchronized override fun clear() {
        prefs.edit().remove(FIELD).apply()
        cached = null
        read = true
    }

    private companion object {
        const val ALIAS = "winflux_session_key"
        const val FIELD = "session"
        const val MODE = "AES/GCM/NoPadding"
    }
}
