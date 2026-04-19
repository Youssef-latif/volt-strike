from django.db import migrations, models
class Migration(migrations.Migration):
    dependencies = [
        ('core', '0006_alter_userprofile_avatar_url'),
    ]
    operations = [
        migrations.AlterField(
            model_name='userprofile',
            name='google_sub',
            field=models.CharField(blank=True, default=None, max_length=128, null=True, unique=True),
        ),
    ]
