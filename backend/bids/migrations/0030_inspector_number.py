from django.db import migrations, models


def assign_numbers(apps, schema_editor):
    Inspector = apps.get_model('bids', 'Inspector')
    Sequence = apps.get_model('bids', 'InspectorNumberSequence')
    number = 10000
    for inspector in Inspector.objects.order_by('pk').iterator():
        number += 1
        inspector.inspectorNumber = number
        inspector.save(update_fields=['inspectorNumber'])
    Sequence.objects.create(pk=1, lastNumber=number)


class Migration(migrations.Migration):
    dependencies = [('bids', '0029_job_external_reference')]
    operations = [
        migrations.CreateModel(name='InspectorNumberSequence', fields=[('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')), ('lastNumber', models.PositiveIntegerField(default=10000))]),
        migrations.AddField(model_name='inspector', name='inspectorNumber', field=models.PositiveIntegerField(null=True, editable=False, unique=True)),
        migrations.RunPython(assign_numbers, migrations.RunPython.noop),
        migrations.AlterField(model_name='inspector', name='inspectorNumber', field=models.PositiveIntegerField(editable=False, unique=True)),
    ]
