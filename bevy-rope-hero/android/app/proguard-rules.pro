# Keep Android GameActivity & MainActivity entry points called from native Rust/C++ JNI
-keep class com.google.androidgamesdk.** { *; }
-keep class com.apexropehero.game.MainActivity { *; }
-keepclassmembers class * extends com.google.androidgamesdk.GameActivity { *; }
