# Keep Android GameActivity, MainActivity, BootActivity, RopiumApp, and CrashReporter classes
-keep class com.google.androidgamesdk.** { *; }
-keep class com.apexropehero.game.RopiumApp { *; }
-keep class com.apexropehero.game.BootActivity { *; }
-keep class com.apexropehero.game.MainActivity { *; }
-keep class com.apexropehero.game.CrashReportActivity { *; }
-keep class com.apexropehero.game.CrashReporter { *; }
-keepclassmembers class * extends com.google.androidgamesdk.GameActivity { *; }
