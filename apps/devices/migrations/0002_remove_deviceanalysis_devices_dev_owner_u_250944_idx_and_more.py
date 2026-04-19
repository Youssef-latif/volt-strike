from django.db import migrations, models
class Migration(migrations.Migration):
    dependencies = [
        ("devices", "0001_initial"),
    ]
    operations = [
        migrations.RemoveIndex(
            model_name="deviceanalysis",
            name="devices_dev_owner_u_250944_idx",
        ),
        migrations.RenameField(
            model_name="deviceanalysis",
            old_name="owner_user",
            new_name="user",
        ),
        migrations.AddIndex(
            model_name="deviceanalysis",
            index=models.Index(
                fields=["user", "owner_session_key", "created_at"],
                name="devices_dev_user_id_7c57e1_idx",
            ),
        ),
    ]
