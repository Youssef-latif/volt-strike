from django.db import migrations, models
class Migration(migrations.Migration):
    dependencies = [
        ("core", "0005_authevent"),
    ]
    operations = [
        migrations.AlterField(
            model_name="userprofile",
            name="avatar_url",
            field=models.TextField(blank=True, default=""),
        ),
    ]
