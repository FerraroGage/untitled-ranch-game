# Builds the signed Android app and an inspectable copy for testing. The key stays outside the repo.
set -e; cd "$(dirname "$0")/../android"; A="$HOME/android-build"; K="$HOME/.ranch-signing"; J=("$A"/jdk-new/jdk-*/)
export JAVA_HOME="$(cygpath -w "${J[0]%/}")" ANDROID_HOME="$(cygpath -w "$A/sdk")" RANCH_KEYSTORE="$(cygpath -m "$K/ranch.keystore")" RANCH_KEYSTORE_PASSWORD="$(cat "$K/password.txt")"
"$A/gradle-8.14.9/bin/gradle" --console=plain assembleRelease assembleDebug > ../shots/apk.log 2>&1 || { tail -20 ../shots/apk.log; exit 1; }
cp app/build/outputs/apk/release/app-release.apk ../release/UntitledRanchGame-Android.apk; ls -la ../release/*.apk
