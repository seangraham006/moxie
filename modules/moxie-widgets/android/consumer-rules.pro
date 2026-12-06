# Glance creates tap handlers by reflection (Class.getDeclaredConstructor().newInstance()),
# so release builds must keep each ActionCallback and its no-argument constructor.
-keep class * implements androidx.glance.appwidget.action.ActionCallback { <init>(); }
