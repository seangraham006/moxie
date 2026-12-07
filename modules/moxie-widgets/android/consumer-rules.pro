# Glance creates tap handlers by reflection (Class.getDeclaredConstructor().newInstance()),
# so release builds must keep each ActionCallback and its no-argument constructor.
-keep class * implements androidx.glance.appwidget.action.ActionCallback { <init>(); }

# Keep each widget class distinct and named. Glance finds a widget's ids by its class name, and
# R8 can merge look-alike classes into one: then refreshing one kind of widget also redrew the
# other, and the activity widget sometimes turned into the check-in widget after a tap.
-keep class * extends androidx.glance.appwidget.GlanceAppWidget { *; }
-keep class * extends androidx.glance.appwidget.GlanceAppWidgetReceiver { *; }
